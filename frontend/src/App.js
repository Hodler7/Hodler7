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
import { Textarea } from './components/ui/textarea';
import { AlertCircle, User, LogOut, Calendar as CalendarIcon, Plus, Save, Trash2 } from 'lucide-react';

const API_BASE_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8001';

// Axios interceptor for auth
axios.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Login Component (не изменился)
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

// Reception Entries Component (Приём лома)
function ReceptionEntriesTab({ dailyRecord, setDailyRecord, isReadOnly }) {
  const addReceptionEntry = () => {
    const newEntry = {
      datetime: new Date().toLocaleString(),
      metal_type: '',
      auto_number: '',
      weight_with_auto: 0,
      weight_without_auto: 0,
      dirt_weight: 0,
      clean_weight: 0,
      contamination: 0,
      price_per_kg: 0,
      total_sum: 0,
      notes: ''
    };
    
    setDailyRecord({
      ...dailyRecord,
      reception_entries: [...(dailyRecord.reception_entries || []), newEntry]
    });
  };

  const updateReceptionEntry = (index, field, value) => {
    const updatedEntries = [...(dailyRecord.reception_entries || [])];
    updatedEntries[index] = {
      ...updatedEntries[index],
      [field]: field.includes('weight') || field.includes('price') || field.includes('sum') || field === 'contamination' ? parseFloat(value) || 0 : value
    };
    
    setDailyRecord({
      ...dailyRecord,
      reception_entries: updatedEntries
    });
  };

  const removeReceptionEntry = (index) => {
    const updatedEntries = [...(dailyRecord.reception_entries || [])];
    updatedEntries.splice(index, 1);
    setDailyRecord({
      ...dailyRecord,
      reception_entries: updatedEntries
    });
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-center">
          <CardTitle>Приём металла за день</CardTitle>
          {!isReadOnly && (
            <Button onClick={addReceptionEntry} size="sm">
              <Plus size={16} className="mr-2" />
              Добавить запись
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Дата/Время</TableHead>
                <TableHead>Тип металла</TableHead>
                <TableHead>№ авто</TableHead>
                <TableHead>Вес с авто</TableHead>
                <TableHead>Вес без авто</TableHead>
                <TableHead>Грязь</TableHead>
                <TableHead>Чистый вес</TableHead>
                <TableHead>Засор %</TableHead>
                <TableHead>Цена/кг</TableHead>
                <TableHead>Сумма</TableHead>
                <TableHead>Примечания</TableHead>
                {!isReadOnly && <TableHead>Действия</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(dailyRecord.reception_entries || []).map((entry, index) => (
                <TableRow key={index}>
                  <TableCell>
                    <Input
                      value={entry.datetime}
                      onChange={(e) => updateReceptionEntry(index, 'datetime', e.target.value)}
                      readOnly={isReadOnly}
                      className="w-32"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      value={entry.metal_type}
                      onChange={(e) => updateReceptionEntry(index, 'metal_type', e.target.value)}
                      placeholder="Fe, Cu, Al..."
                      readOnly={isReadOnly}
                      className="w-24"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      value={entry.auto_number}
                      onChange={(e) => updateReceptionEntry(index, 'auto_number', e.target.value)}
                      readOnly={isReadOnly}
                      className="w-20"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      value={entry.weight_with_auto}
                      onChange={(e) => updateReceptionEntry(index, 'weight_with_auto', e.target.value)}
                      readOnly={isReadOnly}
                      className="w-20"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      value={entry.weight_without_auto}
                      onChange={(e) => updateReceptionEntry(index, 'weight_without_auto', e.target.value)}
                      readOnly={isReadOnly}
                      className="w-20"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      value={entry.dirt_weight}
                      onChange={(e) => updateReceptionEntry(index, 'dirt_weight', e.target.value)}
                      readOnly={isReadOnly}
                      className="w-20"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      value={entry.clean_weight}
                      readOnly
                      className="w-20 bg-gray-50"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      value={entry.contamination}
                      onChange={(e) => updateReceptionEntry(index, 'contamination', e.target.value)}
                      readOnly={isReadOnly}
                      className="w-16"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      value={entry.price_per_kg}
                      onChange={(e) => updateReceptionEntry(index, 'price_per_kg', e.target.value)}
                      readOnly={isReadOnly}
                      className="w-20"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      value={entry.total_sum}
                      readOnly
                      className="w-24 bg-gray-50"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      value={entry.notes}
                      onChange={(e) => updateReceptionEntry(index, 'notes', e.target.value)}
                      readOnly={isReadOnly}
                      className="w-32"
                    />
                  </TableCell>
                  {!isReadOnly && (
                    <TableCell>
                      <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={() => removeReceptionEntry(index)}
                      >
                        <Trash2 size={16} />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

// Shipping Entries Component (Вывоз)
function ShippingEntriesTab({ dailyRecord, setDailyRecord, isReadOnly }) {
  const addShippingEntry = () => {
    const newEntry = {
      datetime: new Date().toLocaleString(),
      metal_type: '',
      weight_kg: 0,
      price_per_kg: 0,
      total_sum: 0,
      notes: ''
    };
    
    setDailyRecord({
      ...dailyRecord,
      shipping_entries: [...(dailyRecord.shipping_entries || []), newEntry]
    });
  };

  const updateShippingEntry = (index, field, value) => {
    const updatedEntries = [...(dailyRecord.shipping_entries || [])];
    updatedEntries[index] = {
      ...updatedEntries[index],
      [field]: field.includes('weight') || field.includes('price') || field.includes('sum') ? parseFloat(value) || 0 : value
    };
    
    setDailyRecord({
      ...dailyRecord,
      shipping_entries: updatedEntries
    });
  };

  const removeShippingEntry = (index) => {
    const updatedEntries = [...(dailyRecord.shipping_entries || [])];
    updatedEntries.splice(index, 1);
    setDailyRecord({
      ...dailyRecord,
      shipping_entries: updatedEntries
    });
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-center">
          <CardTitle>Вывоз металла</CardTitle>
          {!isReadOnly && (
            <Button onClick={addShippingEntry} size="sm">
              <Plus size={16} className="mr-2" />
              Добавить запись
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Дата/Время</TableHead>
              <TableHead>Тип металла</TableHead>
              <TableHead>Вес (кг)</TableHead>
              <TableHead>Цена за кг</TableHead>
              <TableHead>Сумма</TableHead>
              <TableHead>Примечания</TableHead>
              {!isReadOnly && <TableHead>Действия</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {(dailyRecord.shipping_entries || []).map((entry, index) => (
              <TableRow key={index}>
                <TableCell>
                  <Input
                    value={entry.datetime}
                    onChange={(e) => updateShippingEntry(index, 'datetime', e.target.value)}
                    readOnly={isReadOnly}
                    className="w-32"
                  />
                </TableCell>
                <TableCell>
                  <Input
                    value={entry.metal_type}
                    onChange={(e) => updateShippingEntry(index, 'metal_type', e.target.value)}
                    readOnly={isReadOnly}
                    className="w-24"
                  />
                </TableCell>
                <TableCell>
                  <Input
                    type="number"
                    value={entry.weight_kg}
                    onChange={(e) => updateShippingEntry(index, 'weight_kg', e.target.value)}
                    readOnly={isReadOnly}
                    className="w-20"
                  />
                </TableCell>
                <TableCell>
                  <Input
                    type="number"
                    value={entry.price_per_kg}
                    onChange={(e) => updateShippingEntry(index, 'price_per_kg', e.target.value)}
                    readOnly={isReadOnly}
                    className="w-20"
                  />
                </TableCell>
                <TableCell>
                  <Input
                    type="number"
                    value={entry.total_sum}
                    readOnly
                    className="w-24 bg-gray-50"
                  />
                </TableCell>
                <TableCell>
                  <Input
                    value={entry.notes}
                    onChange={(e) => updateShippingEntry(index, 'notes', e.target.value)}
                    readOnly={isReadOnly}
                    className="w-32"
                  />
                </TableCell>
                {!isReadOnly && (
                  <TableCell>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={() => removeShippingEntry(index)}
                    >
                      <Trash2 size={16} />
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

// Expenses Component (Расходы)
function ExpensesTab({ dailyRecord, setDailyRecord, isReadOnly }) {
  const addExpenseEntry = () => {
    const newEntry = {
      description: '',
      amount: 0,
      notes: ''
    };
    
    setDailyRecord({
      ...dailyRecord,
      expense_entries: [...(dailyRecord.expense_entries || []), newEntry]
    });
  };

  const updateExpenseEntry = (index, field, value) => {
    const updatedEntries = [...(dailyRecord.expense_entries || [])];
    updatedEntries[index] = {
      ...updatedEntries[index],
      [field]: field === 'amount' ? parseFloat(value) || 0 : value
    };
    
    setDailyRecord({
      ...dailyRecord,
      expense_entries: updatedEntries
    });
  };

  const removeExpenseEntry = (index) => {
    const updatedEntries = [...(dailyRecord.expense_entries || [])];
    updatedEntries.splice(index, 1);
    setDailyRecord({
      ...dailyRecord,
      expense_entries: updatedEntries
    });
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-center">
          <CardTitle>Расходы денежных средств</CardTitle>
          {!isReadOnly && (
            <Button onClick={addExpenseEntry} size="sm">
              <Plus size={16} className="mr-2" />
              Добавить расход
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Описание</TableHead>
              <TableHead>Сумма</TableHead>
              <TableHead>Примечания</TableHead>
              {!isReadOnly && <TableHead>Действия</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {(dailyRecord.expense_entries || []).map((entry, index) => (
              <TableRow key={index}>
                <TableCell>
                  <Input
                    value={entry.description}
                    onChange={(e) => updateExpenseEntry(index, 'description', e.target.value)}
                    placeholder="Описание расхода"
                    readOnly={isReadOnly}
                  />
                </TableCell>
                <TableCell>
                  <Input
                    type="number"
                    value={entry.amount}
                    onChange={(e) => updateExpenseEntry(index, 'amount', e.target.value)}
                    readOnly={isReadOnly}
                    className="w-24"
                  />
                </TableCell>
                <TableCell>
                  <Input
                    value={entry.notes}
                    onChange={(e) => updateExpenseEntry(index, 'notes', e.target.value)}
                    readOnly={isReadOnly}
                  />
                </TableCell>
                {!isReadOnly && (
                  <TableCell>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={() => removeExpenseEntry(index)}
                    >
                      <Trash2 size={16} />
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

// Main Application Component
function MainApp({ user, onLogout }) {
  const [currentDate, setCurrentDate] = useState(new Date().toISOString().split('T')[0]);
  const [dailyRecord, setDailyRecord] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showCalendar, setShowCalendar] = useState(false);

  const isReadOnly = user.role === 'accountant';
  const isAdmin = user.role === 'admin';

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
      const response = await axios.put(
        `${API_BASE_URL}/api/daily-record/${user.reception_point}/${currentDate}`,
        dailyRecord
      );
      
      if (response.data.record) {
        setDailyRecord(response.data.record);
      }
      
      alert('Данные сохранены успешно. Все расчеты обновлены.');
    } catch (error) {
      alert('Ошибка сохранения: ' + (error.response?.data?.detail || 'Неизвестная ошибка'));
    }
  };

  const updateMetalStart = (index, field, value) => {
    const updatedRecord = { ...dailyRecord };
    if (!updatedRecord.metal_start[index]) {
      updatedRecord.metal_start[index] = { metal_type: '', weight_kg: 0, cost_rub: 0, avg_price: 0 };
    }
    updatedRecord.metal_start[index][field] = field === 'metal_type' ? value : parseFloat(value) || 0;
    setDailyRecord(updatedRecord);
  };

  const addMetalRow = () => {
    const updatedRecord = { ...dailyRecord };
    updatedRecord.metal_start.push({ metal_type: '', weight_kg: 0, cost_rub: 0, avg_price: 0 });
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
              
              {!isReadOnly && (
                <Button variant="outline" size="sm" onClick={saveDailyRecord}>
                  <Save size={16} className="mr-2" />
                  Сохранить
                </Button>
              )}
              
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
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <h3 className="font-medium text-gray-900">На начало дня</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>Остаток наличных (руб.)</Label>
                        <Input
                          type="number"
                          value={dailyRecord.money_start_cash || 0}
                          onChange={(e) => setDailyRecord({
                            ...dailyRecord,
                            money_start_cash: parseFloat(e.target.value) || 0
                          })}
                          readOnly={isReadOnly}
                        />
                      </div>
                      <div>
                        <Label>Остаток безнал (руб.)</Label>
                        <Input
                          type="number"
                          value={dailyRecord.money_start_bank || 0}
                          onChange={(e) => setDailyRecord({
                            ...dailyRecord,
                            money_start_bank: parseFloat(e.target.value) || 0
                          })}
                          readOnly={isReadOnly}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <h3 className="font-medium text-gray-900">На конец дня (рассчитано)</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>Остаток наличных (руб.)</Label>
                        <Input
                          type="number"
                          value={dailyRecord.money_end_cash || 0}
                          readOnly
                          className="bg-gray-50"
                        />
                      </div>
                      <div>
                        <Label>Остаток безнал (руб.)</Label>
                        <Input
                          type="number"
                          value={dailyRecord.money_end_bank || 0}
                          readOnly
                          className="bg-gray-50"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Metal Remainings */}
            <Card>
              <CardHeader>
                <div className="flex justify-between items-center">
                  <CardTitle>Остатки металла</CardTitle>
                  <div className="flex space-x-2">
                    {!isReadOnly && (
                      <Button onClick={addMetalRow} size="sm">
                        <Plus size={16} className="mr-2" />
                        Добавить металл
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-6">
                  <div>
                    <h3 className="font-medium text-gray-900 mb-4">На начало дня</h3>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Наименование</TableHead>
                          <TableHead>Вес (кг)</TableHead>
                          <TableHead>Стоимость (руб.)</TableHead>
                          <TableHead>Ср. цена</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(dailyRecord.metal_start || []).map((metal, index) => (
                          <TableRow key={index}>
                            <TableCell>
                              <Input
                                value={metal.metal_type || ''}
                                onChange={(e) => updateMetalStart(index, 'metal_type', e.target.value)}
                                placeholder="Fe, Cu, Al..."
                                readOnly={isReadOnly}
                                className="w-20"
                              />
                            </TableCell>
                            <TableCell>
                              <Input
                                type="number"
                                value={metal.weight_kg || 0}
                                readOnly
                                className="w-20 bg-gray-50"
                              />
                            </TableCell>
                            <TableCell>
                              <Input
                                type="number"
                                value={metal.cost_rub || 0}
                                readOnly
                                className="w-24 bg-gray-50"
                              />
                            </TableCell>
                            <TableCell>
                              <Input
                                type="number"
                                value={metal.avg_price || 0}
                                readOnly
                                className="w-20 bg-gray-50"
                              />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  
                  <div>
                    <h3 className="font-medium text-gray-900 mb-4">На конец дня (рассчитано)</h3>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Наименование</TableHead>
                          <TableHead>Вес (кг)</TableHead>
                          <TableHead>Стоимость (руб.)</TableHead>
                          <TableHead>Ср. цена</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(dailyRecord.metal_end || []).map((metal, index) => (
                          <TableRow key={index}>
                            <TableCell>{metal.metal_type}</TableCell>
                            <TableCell>{metal.weight_kg?.toFixed(2)}</TableCell>
                            <TableCell>{metal.cost_rub?.toFixed(2)}</TableCell>
                            <TableCell>{metal.avg_price?.toFixed(2)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Tabs for different operations */}
            <Tabs defaultValue="reception" className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="reception">Приём лома</TabsTrigger>
                <TabsTrigger value="shipping">Вывоз и продажа</TabsTrigger>
                <TabsTrigger value="expenses">Расходы</TabsTrigger>
              </TabsList>
              
              <TabsContent value="reception" className="space-y-4">
                <ReceptionEntriesTab 
                  dailyRecord={dailyRecord}
                  setDailyRecord={setDailyRecord}
                  isReadOnly={isReadOnly}
                />
              </TabsContent>
              
              <TabsContent value="shipping" className="space-y-4">
                <ShippingEntriesTab 
                  dailyRecord={dailyRecord}
                  setDailyRecord={setDailyRecord}
                  isReadOnly={isReadOnly}
                />
              </TabsContent>
              
              <TabsContent value="expenses" className="space-y-4">
                <ExpensesTab 
                  dailyRecord={dailyRecord}
                  setDailyRecord={setDailyRecord}
                  isReadOnly={isReadOnly}
                />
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