import os
import json
import uuid
from datetime import datetime, timedelta
from typing import List, Optional, Dict, Any
from fastapi import FastAPI, HTTPException, Depends, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from motor.motor_asyncio import AsyncIOMotorClient
from passlib.context import CryptContext
import jwt
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="Металлолом Учет API")

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Database
MONGO_URL = os.environ.get('MONGO_URL', 'mongodb://localhost:27017')
client = AsyncIOMotorClient(MONGO_URL)
db = client.metalrecords

# Security
security = HTTPBearer()
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
SECRET_KEY = "your-secret-key-here"

# Пункты приема
RECEPTION_POINTS = [
    "Московская", "Гоголя", "Шевелюха", "Гагарина", "Кузнечиха", "Яковлевская"
]

# Models
class User(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    username: str
    password_hash: str
    role: str  # user, admin, accountant
    reception_point: Optional[str] = None

class LoginRequest(BaseModel):
    username: str
    password: str
    reception_point: str

class MetalRemaining(BaseModel):
    name: str
    weight_kg: float = 0.0
    cost_rub: float = 0.0

class DailyRecord(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    reception_point: str
    date: str  # YYYY-MM-DD
    created_at: datetime = Field(default_factory=datetime.now)
    updated_at: datetime = Field(default_factory=datetime.now)
    
    # Остатки на начало дня
    money_start: float = 0.0
    metal_start: List[MetalRemaining] = []
    
    # Поступления за день (данные с листа "Приём лома")
    metal_received: List[Dict[str, Any]] = []
    
    # Расходы ДС
    expenses: List[Dict[str, Any]] = []
    
    # Вывоз металла
    metal_shipped: List[Dict[str, Any]] = []
    
    # Остатки на конец дня (рассчитываются автоматически)
    money_end: float = 0.0
    metal_end: List[MetalRemaining] = []
    
    # Статус записи
    is_locked: bool = False  # заблокировано для редактирования

class ReceptionPointConfig(BaseModel):
    name: str
    users: List[Dict[str, str]]  # username, password для обычных пользователей

# Функции аутентификации
def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password):
    return pwd_context.hash(password)

def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(days=1)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm="HS256")
    return encoded_jwt

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=["HS256"])
        user_id = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
        
        user = await db.users.find_one({"id": user_id}, {"_id": 0})  # Исключаем _id
        if user is None:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

# Инициализация базы данных
async def init_db():
    # Создание пользователей по умолчанию
    existing_admin = await db.users.find_one({"username": "admin"})
    if not existing_admin:
        users_data = [
            {
                "id": str(uuid.uuid4()),
                "username": "admin",
                "password_hash": get_password_hash("admin123"),
                "role": "admin",
                "reception_point": None
            },
            {
                "id": str(uuid.uuid4()),
                "username": "accountant",
                "password_hash": get_password_hash("accountant123"),
                "role": "accountant",
                "reception_point": None
            }
        ]
        
        # Создание пользователей для каждого пункта приема
        for point in RECEPTION_POINTS:
            users_data.append({
                "id": str(uuid.uuid4()),
                "username": f"user_{point.lower().replace(' ', '_')}",
                "password_hash": get_password_hash("user123"),
                "role": "user",
                "reception_point": point
            })
        
        await db.users.insert_many(users_data)

@app.on_event("startup")
async def startup_event():
    await init_db()

# API Endpoints
@app.get("/api/health")
async def health_check():
    return {"status": "ok", "timestamp": datetime.now()}

@app.get("/api/reception-points")
async def get_reception_points():
    return {"points": RECEPTION_POINTS}

@app.post("/api/login")
async def login(request: LoginRequest):
    # Поиск пользователя
    user = await db.users.find_one({"username": request.username}, {"_id": 0})  # Исключаем _id
    if not user or not verify_password(request.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Неверные учетные данные")
    
    # Проверка доступа к пункту приема
    if user["role"] == "user" and user["reception_point"] != request.reception_point:
        raise HTTPException(status_code=403, detail="Нет доступа к данному пункту приема")
    
    access_token = create_access_token(data={"sub": user["id"], "role": user["role"], "reception_point": request.reception_point})
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "username": user["username"],
            "role": user["role"],
            "reception_point": request.reception_point
        }
    }

@app.get("/api/daily-record/{reception_point}/{date}")
async def get_daily_record(reception_point: str, date: str, current_user: dict = Depends(get_current_user)):
    # Проверка доступа
    if current_user["role"] == "user" and current_user.get("reception_point") != reception_point:
        raise HTTPException(status_code=403, detail="Нет доступа к данному пункту")
    
    record = await db.daily_records.find_one({"reception_point": reception_point, "date": date})
    
    if not record:
        # Создание новой записи с переносом остатков
        previous_date = get_previous_working_date(date)
        previous_record = await db.daily_records.find_one(
            {"reception_point": reception_point, "date": previous_date}
        )
        
        new_record = DailyRecord(
            reception_point=reception_point,
            date=date,
            money_start=previous_record["money_end"] if previous_record else 0.0,
            metal_start=previous_record["metal_end"] if previous_record else []
        )
        
        new_record_dict = new_record.dict()
        await db.daily_records.insert_one(new_record_dict)
        return new_record_dict
    
    # Удаляем _id перед возвратом для сериализации JSON
    record.pop('_id', None)
    return record

@app.put("/api/daily-record/{reception_point}/{date}")
async def update_daily_record(reception_point: str, date: str, record_data: dict, current_user: dict = Depends(get_current_user)):
    # Проверка доступа
    if current_user["role"] == "user":
        # Пользователи могут редактировать только текущий день
        today = datetime.now().strftime("%Y-%m-%d")
        if date != today:
            raise HTTPException(status_code=403, detail="Можно редактировать только текущий день")
        
        if current_user.get("reception_point") != reception_point:
            raise HTTPException(status_code=403, detail="Нет доступа к данному пункту")
    
    # Обновление записи
    record_data["updated_at"] = datetime.now()
    
    # Пересчет остатков на конец дня
    record_data = calculate_end_remainings(record_data)
    
    await db.daily_records.update_one(
        {"reception_point": reception_point, "date": date},
        {"$set": record_data},
        upsert=True
    )
    
    # Если это админ и он редактирует прошлый день, нужно пересчитать последующие дни
    if current_user["role"] == "admin" and date < datetime.now().strftime("%Y-%m-%d"):
        await recalculate_subsequent_days(reception_point, date)
    
    return {"success": True}

@app.get("/api/daily-records/{reception_point}")
async def get_daily_records_list(reception_point: str, current_user: dict = Depends(get_current_user)):
    # Проверка доступа
    if current_user["role"] == "user" and current_user.get("reception_point") != reception_point:
        raise HTTPException(status_code=403, detail="Нет доступа к данному пункту")
    
    records = await db.daily_records.find(
        {"reception_point": reception_point},
        {"date": 1, "created_at": 1, "is_locked": 1, "_id": 0}  # Исключаем _id из результата
    ).sort("date", -1).to_list(100)
    
    return {"records": records}

def get_previous_working_date(date_str: str) -> str:
    """Получить предыдущий рабочий день (пропускаем выходные)"""
    date = datetime.strptime(date_str, "%Y-%m-%d")
    previous_date = date - timedelta(days=1)
    
    # Пропускаем выходные (суббота=5, воскресенье=6)
    while previous_date.weekday() in [5, 6]:
        previous_date -= timedelta(days=1)
    
    return previous_date.strftime("%Y-%m-%d")

def calculate_end_remainings(record_data: dict) -> dict:
    """Расчет остатков на конец дня"""
    # Простая логика расчета - в реальности здесь будут сложные формулы из Excel
    
    # Остаток денег = остаток на начало + поступления - расходы
    money_received = sum(item.get("amount", 0) for item in record_data.get("metal_received", []))
    money_expenses = sum(item.get("amount", 0) for item in record_data.get("expenses", []))
    
    record_data["money_end"] = record_data.get("money_start", 0) + money_received - money_expenses
    
    # Остатки металла = остаток на начало + поступления - вывоз
    # Здесь нужна более сложная логика группировки по типам металла
    record_data["metal_end"] = record_data.get("metal_start", [])
    
    return record_data

async def recalculate_subsequent_days(reception_point: str, start_date: str):
    """Пересчет последующих дней при изменении предыдущих данных"""
    # Получаем все записи после измененной даты
    subsequent_records = await db.daily_records.find(
        {"reception_point": reception_point, "date": {"$gt": start_date}},
        {"_id": 0}  # Исключаем _id
    ).sort("date", 1).to_list(None)
    
    for record in subsequent_records:
        # Получаем предыдущий день
        previous_date = get_previous_working_date(record["date"])
        previous_record = await db.daily_records.find_one(
            {"reception_point": reception_point, "date": previous_date},
            {"_id": 0}  # Исключаем _id
        )
        
        if previous_record:
            # Обновляем остатки на начало дня
            record["money_start"] = previous_record["money_end"]
            record["metal_start"] = previous_record["metal_end"]
            
            # Пересчитываем остатки на конец дня
            record = calculate_end_remainings(record)
            
            # Сохраняем
            await db.daily_records.update_one(
                {"id": record["id"]},
                {"$set": record}
            )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)