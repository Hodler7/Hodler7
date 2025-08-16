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

class MetalEntry(BaseModel):
    """Запись о приеме металла"""
    datetime: str = ""
    metal_type: str = ""  # Тип металла
    auto_number: str = ""  # Номер авто
    weight_with_auto: float = 0.0  # Вес авто с металлом
    weight_without_auto: float = 0.0  # Вес авто без металла
    dirt_weight: float = 0.0  # Вес грязи
    clean_weight: float = 0.0  # Чистый вес металла (автоматически рассчитывается)
    contamination: float = 0.0  # Засор %
    price_per_kg: float = 0.0  # Цена за кг
    total_sum: float = 0.0  # Сумма (автоматически рассчитывается)
    notes: str = ""

class ShippingEntry(BaseModel):
    """Запись о вывозе металла"""
    datetime: str = ""
    metal_type: str = ""
    weight_kg: float = 0.0
    price_per_kg: float = 0.0
    total_sum: float = 0.0
    notes: str = ""

class ExpenseEntry(BaseModel):
    """Запись о расходах"""
    description: str = ""
    amount: float = 0.0
    notes: str = ""

class MetalBalance(BaseModel):
    """Остаток металла"""
    metal_type: str
    weight_kg: float = 0.0
    cost_rub: float = 0.0
    avg_price: float = 0.0

class DailyRecord(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    reception_point: str
    date: str  # YYYY-MM-DD
    created_at: datetime = Field(default_factory=datetime.now)
    updated_at: datetime = Field(default_factory=datetime.now)
    
    # Остатки на начало дня
    money_start_cash: float = 0.0  # Остаток наличных
    money_start_bank: float = 0.0  # Остаток безнал
    metal_start: List[MetalBalance] = []
    
    # Операции за день
    reception_entries: List[MetalEntry] = []  # Приём лома
    shipping_entries: List[ShippingEntry] = []  # Вывоз
    expense_entries: List[ExpenseEntry] = []  # Расходы
    income_entries: List[Dict[str, Any]] = []  # Поступления ДС
    
    # Рассчитываемые поля (как в Excel)
    money_end_cash: float = 0.0  # Остаток наличных на конец дня
    money_end_bank: float = 0.0  # Остаток безнал на конец дня
    metal_end: List[MetalBalance] = []  # Остатки металла на конец дня
    
    # Статус записи
    is_locked: bool = False

# Функции аутентификации (не изменились)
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
        
        user = await db.users.find_one({"id": user_id}, {"_id": 0})
        if user is None:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

# Инициализация базы данных
async def init_db():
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

# ФОРМУЛЫ ИЗ EXCEL (перенесены в Python)
def calculate_metal_entry_totals(entry: MetalEntry) -> MetalEntry:
    """Расчет итоговых значений для записи приема металла (как в Excel)"""
    # Чистый вес = Вес с авто - Вес без авто - Грязь
    entry.clean_weight = max(0, entry.weight_with_auto - entry.weight_without_auto - entry.dirt_weight)
    
    # Учет засора
    if entry.contamination > 0:
        entry.clean_weight = entry.clean_weight * (1 - entry.contamination / 100)
    
    # Общая сумма = Чистый вес * Цена за кг
    entry.total_sum = entry.clean_weight * entry.price_per_kg
    
    return entry

def calculate_shipping_entry_totals(entry: ShippingEntry) -> ShippingEntry:
    """Расчет итоговых значений для записи вывоза"""
    entry.total_sum = entry.weight_kg * entry.price_per_kg
    return entry

def calculate_daily_totals(record: DailyRecord) -> DailyRecord:
    """Основные расчеты по дню (формулы из Excel)"""
    
    # 1. Группировка приема металла по типам
    reception_by_metal = {}
    for entry in record.reception_entries:
        metal_type = entry.metal_type
        if metal_type not in reception_by_metal:
            reception_by_metal[metal_type] = {"weight": 0.0, "sum": 0.0}
        reception_by_metal[metal_type]["weight"] += entry.clean_weight
        reception_by_metal[metal_type]["sum"] += entry.total_sum
    
    # 2. Группировка вывоза по типам
    shipping_by_metal = {}
    for entry in record.shipping_entries:
        metal_type = entry.metal_type
        if metal_type not in shipping_by_metal:
            shipping_by_metal[metal_type] = {"weight": 0.0, "sum": 0.0}
        shipping_by_metal[metal_type]["weight"] += entry.weight_kg
        shipping_by_metal[metal_type]["sum"] += entry.total_sum
    
    # 3. Расчет остатков металла на конец дня (формула из Excel)
    record.metal_end = []
    
    # Получаем все уникальные типы металла
    all_metal_types = set()
    for metal in record.metal_start:
        all_metal_types.add(metal.metal_type)
    for metal_type in reception_by_metal.keys():
        all_metal_types.add(metal_type)
    for metal_type in shipping_by_metal.keys():
        all_metal_types.add(metal_type)
    
    for metal_type in all_metal_types:
        # Остаток на начало дня
        start_weight = 0.0
        start_cost = 0.0
        for metal in record.metal_start:
            if metal.metal_type == metal_type:
                start_weight = metal.weight_kg
                start_cost = metal.cost_rub
                break
        
        # Поступления за день
        received_weight = reception_by_metal.get(metal_type, {}).get("weight", 0.0)
        received_sum = reception_by_metal.get(metal_type, {}).get("sum", 0.0)
        
        # Вывоз за день
        shipped_weight = shipping_by_metal.get(metal_type, {}).get("weight", 0.0)
        shipped_sum = shipping_by_metal.get(metal_type, {}).get("sum", 0.0)
        
        # Остаток на конец дня = Начало + Поступления - Вывоз
        end_weight = start_weight + received_weight - shipped_weight
        end_cost = start_cost + received_sum - shipped_sum
        
        # Добавляем премию Fe (как в Excel формуле U41)
        if metal_type.lower() in ['fe', 'железо', 'чугун']:
            fe_premium = received_sum * 0.1  # 10% премия
            end_cost += fe_premium
        
        # Средняя цена
        avg_price = (end_cost / end_weight) if end_weight > 0 else 0.0
        
        if end_weight > 0 or end_cost > 0:  # Добавляем только если есть остаток
            record.metal_end.append(MetalBalance(
                metal_type=metal_type,
                weight_kg=end_weight,
                cost_rub=end_cost,
                avg_price=avg_price
            ))
    
    # 4. Расчет денежных остатков (формулы из Excel G15, G16, L16)
    
    # Поступления денег за день
    total_reception_sum = sum(entry.total_sum for entry in record.reception_entries)
    total_income = sum(item.get("amount", 0) for item in record.income_entries)
    
    # Расходы за день
    total_expenses = sum(entry.amount for entry in record.expense_entries)
    total_shipping_cost = sum(entry.total_sum for entry in record.shipping_entries)
    
    # Остаток наличных на конец дня
    record.money_end_cash = (
        record.money_start_cash + 
        total_reception_sum + 
        total_income - 
        total_expenses - 
        total_shipping_cost
    )
    
    # Остаток безнал (пока простая логика)
    record.money_end_bank = record.money_start_bank
    
    return record

def get_previous_working_date(date_str: str) -> str:
    """Получить предыдущий рабочий день"""
    date = datetime.strptime(date_str, "%Y-%m-%d")
    previous_date = date - timedelta(days=1)
    
    while previous_date.weekday() in [5, 6]:
        previous_date -= timedelta(days=1)
    
    return previous_date.strftime("%Y-%m-%d")

# API Endpoints
@app.get("/api/health")
async def health_check():
    return {"status": "ok", "timestamp": datetime.now()}

@app.get("/api/reception-points")
async def get_reception_points():
    return {"points": RECEPTION_POINTS}

@app.post("/api/login")
async def login(request: LoginRequest):
    user = await db.users.find_one({"username": request.username}, {"_id": 0})
    if not user or not verify_password(request.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Неверные учетные данные")
    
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
    if current_user["role"] == "user" and current_user.get("reception_point") != reception_point:
        raise HTTPException(status_code=403, detail="Нет доступа к данному пункту")
    
    record = await db.daily_records.find_one({"reception_point": reception_point, "date": date})
    
    if not record:
        # Создание новой записи с переносом остатков
        previous_date = get_previous_working_date(date)
        previous_record = await db.daily_records.find_one(
            {"reception_point": reception_point, "date": previous_date},
            {"_id": 0}
        )
        
        new_record = DailyRecord(
            reception_point=reception_point,
            date=date,
            money_start_cash=previous_record["money_end_cash"] if previous_record else 0.0,
            money_start_bank=previous_record["money_end_bank"] if previous_record else 0.0,
            metal_start=previous_record["metal_end"] if previous_record else []
        )
        
        new_record_dict = new_record.dict()
        await db.daily_records.insert_one(new_record_dict)
        return new_record_dict
    
    record.pop('_id', None)
    return record

@app.put("/api/daily-record/{reception_point}/{date}")
async def update_daily_record(reception_point: str, date: str, record_data: dict, current_user: dict = Depends(get_current_user)):
    if current_user["role"] == "user":
        today = datetime.now().strftime("%Y-%m-%d")
        if date != today:
            raise HTTPException(status_code=403, detail="Можно редактировать только текущий день")
        
        if current_user.get("reception_point") != reception_point:
            raise HTTPException(status_code=403, detail="Нет доступа к данному пункту")
    
    # Пересчет всех записей приема металла
    if "reception_entries" in record_data:
        for i, entry_data in enumerate(record_data["reception_entries"]):
            entry = MetalEntry(**entry_data)
            entry = calculate_metal_entry_totals(entry)
            record_data["reception_entries"][i] = entry.dict()
    
    # Пересчет всех записей вывоза
    if "shipping_entries" in record_data:
        for i, entry_data in enumerate(record_data["shipping_entries"]):
            entry = ShippingEntry(**entry_data)
            entry = calculate_shipping_entry_totals(entry)
            record_data["shipping_entries"][i] = entry.dict()
    
    # Создаем объект DailyRecord и выполняем расчеты
    daily_record = DailyRecord(**record_data)
    daily_record = calculate_daily_totals(daily_record)
    
    # Обновляем данные
    record_data = daily_record.dict()
    record_data["updated_at"] = datetime.now()
    
    await db.daily_records.update_one(
        {"reception_point": reception_point, "date": date},
        {"$set": record_data},
        upsert=True
    )
    
    return {"success": True, "record": record_data}

@app.get("/api/daily-records/{reception_point}")
async def get_daily_records_list(reception_point: str, current_user: dict = Depends(get_current_user)):
    if current_user["role"] == "user" and current_user.get("reception_point") != reception_point:
        raise HTTPException(status_code=403, detail="Нет доступа к данному пункту")
    
    records = await db.daily_records.find(
        {"reception_point": reception_point},
        {"date": 1, "created_at": 1, "is_locked": 1, "_id": 0}
    ).sort("date", -1).to_list(100)
    
    return {"records": records}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)