import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import axios from 'axios';
import './App.css';

// Import shadcn components
import { Button } from './components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './components/ui/card';
import { Input } from './components/ui/input';
import { Label } from './components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs';
import { Calendar } from './components/ui/calendar';
import { Badge } from './components/ui/badge';
import { AlertCircle, User, LogOut, Calendar as CalendarIcon, Plus, Save } from 'lucide-react';

const API_BASE_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8001';

// Axios interceptor for auth
axios.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Login Component
function LoginPage({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [receptionPoint, setReceptionPoint] = useState('');
  const [receptionPoints, setReceptionPoints] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchReceptionPoints();
  }, []);

  const fetchReceptionPoints = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/api/reception-points`);
      setReceptionPoints(response.data.points);
    } catch (error) {
      setError('Ошибка загрузки пунктов приема');
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await axios.post(`${API_BASE_URL}/api/login`, {
        username,
        password,
        reception_point: receptionPoint
      });

      localStorage.setItem('access_token', response.data.access_token);
      localStorage.setItem('user', JSON.stringify(response.data.user));
      onLogin(response.data.user);
    } catch (error) {
      setError(error.response?.data?.detail || 'Ошибка авторизации');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold text-slate-800">Учет Металлолома</CardTitle>
          <CardDescription>Войдите в систему для продолжения</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username">Логин</Label>
              <Input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Введите логин"
                required
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="password">Пароль</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Введите пароль"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="reception-point">Пункт приема</Label>
              <Select value={receptionPoint} onValueChange={setReceptionPoint} required>
                <SelectTrigger>
                  <SelectValue placeholder="Выберите пункт приема" />
                </SelectTrigger>
                <SelectContent>
                  {receptionPoints.map((point) => (
                    <SelectItem key={point} value={point}>
                      {point}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {error && (
              <div className="flex items-center space-x-2 text-red-600 text-sm">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Вход...' : 'Войти'}
            </Button>
          </form>

          <div className="mt-6 p-4 bg-blue-50 rounded-lg text-sm">
            <p className="font-medium mb-2">Тестовые аккаунты:</p>
            <p><strong>Администратор:</strong> admin / admin123</p>
            <p><strong>Бухгалтер:</strong> accountant / accountant123</p>
            <p><strong>Пользователь:</strong> user_московская / user123</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Main Application Component
function MainApp({ user, onLogout }) {
  const [currentDate, setCurrentDate] = useState(new Date().toISOString().split('T')[0]);
  const [dailyRecord, setDailyRecord] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showCalendar, setShowCalendar] = useState(false);

  useEffect(() => {
    fetchDailyRecord(currentDate);
  }, [currentDate]);

  const fetchDailyRecord = async (date) => {
    setLoading(true);
    try {
      const response = await axios.get(
        `${API_BASE_URL}/api/daily-record/${user.reception_point}/${date}`
      );
      setDailyRecord(response.data);
    } catch (error) {
      console.error('Ошибка загрузки данных:', error);
    } finally {
      setLoading(false);
    }
  };

  const saveDailyRecord = async () => {
    if (!dailyRecord) return;

    try {
      await axios.put(
        `${API_BASE_URL}/api/daily-record/${user.reception_point}/${currentDate}`,
        dailyRecord
      );
      alert('Данные сохранены успешно');
    } catch (error) {
      alert('Ошибка сохранения: ' + (error.response?.data?.detail || 'Неизвестная ошибка'));
    }
  };

  const updateMetalStart = (index, field, value) => {
    const updatedRecord = { ...dailyRecord };
    if (!updatedRecord.metal_start[index]) {
      updatedRecord.metal_start[index] = { name: '', weight_kg: 0, cost_rub: 0 };
    }
    updatedRecord.metal_start[index][field] = field === 'name' ? value : parseFloat(value) || 0;
    setDailyRecord(updatedRecord);
  };

  const addMetalRow = () => {
    const updatedRecord = { ...dailyRecord };
    updatedRecord.metal_start.push({ name: '', weight_kg: 0, cost_rub: 0 });
    setDailyRecord(updatedRecord);
  };

  const handleDateSelect = (date) => {
    const dateStr = date.toISOString().split('T')[0];
    setCurrentDate(dateStr);
    setSelectedDate(date);
    setShowCalendar(false);
  };

  if (loading && !dailyRecord) {
    return <div className="flex items-center justify-center min-h-screen">Загрузка...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-4">
              <h1 className="text-xl font-semibold text-gray-900">
                Учет Металлолома - {user.reception_point}
              </h1>
              <Badge variant="outline" className="capitalize">
                {user.role === 'admin' ? 'Администратор' : 
                 user.role === 'accountant' ? 'Бухгалтер' : 'Пользователь'}
              </Badge>
            </div>
            
            <div className="flex items-center space-x-4">
              <Button 
                variant="outline" 
                size="sm"
                onClick={() => setShowCalendar(!showCalendar)}
              >
                <CalendarIcon size={16} className="mr-2" />
                {currentDate}
              </Button>
              
              <Button variant="outline" size="sm" onClick={saveDailyRecord}>
                <Save size={16} className="mr-2" />
                Сохранить
              </Button>
              
              <Button variant="outline" size="sm" onClick={onLogout}>
                <LogOut size={16} className="mr-2" />
                Выход
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Calendar Selector */}
        {showCalendar && (
          <Card className="mb-6">
            <CardContent className="p-4">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={handleDateSelect}
                className="rounded-md border"
              />
            </CardContent>
          </Card>
        )}

        {dailyRecord && (
          <div className="space-y-6">
            {/* Financial Summary */}
            <Card>
              <CardHeader>
                <CardTitle>Денежные средства</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Остаток на начало дня (руб.)</Label>
                    <Input
                      type="number"
                      value={dailyRecord.money_start}
                      onChange={(e) => setDailyRecord({
                        ...dailyRecord,
                        money_start: parseFloat(e.target.value) || 0
                      })}
                      readOnly={user.role === 'accountant'}
                    />
                  </div>
                  <div>
                    <Label>Остаток на конец дня (руб.)</Label>
                    <Input
                      type="number"
                      value={dailyRecord.money_end}
                      readOnly
                      className="bg-gray-50"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Metal Remainings */}
            <Card>
              <CardHeader>
                <div className="flex justify-between items-center">
                  <CardTitle>Остатки металла на начало дня</CardTitle>
                  {user.role !== 'accountant' && (
                    <Button onClick={addMetalRow} size="sm">
                      <Plus size={16} className="mr-2" />
                      Добавить
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Наименование</TableHead>
                      <TableHead>Вес (кг)</TableHead>
                      <TableHead>Стоимость (руб.)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dailyRecord.metal_start.map((metal, index) => (
                      <TableRow key={index}>
                        <TableCell>
                          <Input
                            value={metal.name}
                            onChange={(e) => updateMetalStart(index, 'name', e.target.value)}
                            placeholder="Название металла"
                            readOnly={user.role === 'accountant'}
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            value={metal.weight_kg}
                            readOnly
                            className="bg-gray-50"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            value={metal.cost_rub}
                            readOnly
                            className="bg-gray-50"
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* Tabs for different sections */}
            <Tabs defaultValue="reception" className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="reception">Приём лома</TabsTrigger>
                <TabsTrigger value="shipping">Вывоз и продажа</TabsTrigger>
                <TabsTrigger value="expenses">Расходы</TabsTrigger>
              </TabsList>
              
              <TabsContent value="reception" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle>Приём металла за день</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-gray-600">
                      Данная секция будет содержать таблицу приема металла с полями:
                      дата/время, тип металла, вес, цена, сумма, примечания
                    </p>
                  </CardContent>
                </Card>
              </TabsContent>
              
              <TabsContent value="shipping" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle>Вывоз, разбор, продажа</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-gray-600">
                      Данная секция будет содержать таблицу вывоза металла
                    </p>
                  </CardContent>
                </Card>
              </TabsContent>
              
              <TabsContent value="expenses" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle>Расходы денежных средств</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-gray-600">
                      Данная секция будет содержать таблицу расходов
                    </p>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        )}
      </div>
    </div>
  );
}

// Main App Component
function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check if user is already logged in
    const token = localStorage.getItem('access_token');
    const userData = localStorage.getItem('user');
    
    if (token && userData) {
      setUser(JSON.parse(userData));
    }
    setLoading(false);
  }, []);

  const handleLogin = (userData) => {
    setUser(userData);
  };

  const handleLogout = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user');
    setUser(null);
  };

  if (loading) {
    return <div className="flex items-center justify-center min-h-screen">Загрузка...</div>;
  }

  return (
    <Router>
      <div className="App">
        {!user ? (
          <LoginPage onLogin={handleLogin} />
        ) : (
          <MainApp user={user} onLogout={handleLogout} />
        )}
      </div>
    </Router>
  );
}

export default App;