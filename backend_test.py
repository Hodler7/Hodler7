import requests
import sys
import json
from datetime import datetime, timedelta

class MetalRecordsAPITester:
    def __init__(self, base_url="https://metalrecords.preview.emergentagent.com"):
        self.base_url = base_url
        self.token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.current_user = None

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.base_url}/{endpoint}"
        test_headers = {'Content-Type': 'application/json'}
        
        if self.token:
            test_headers['Authorization'] = f'Bearer {self.token}'
        
        if headers:
            test_headers.update(headers)

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=test_headers)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=test_headers)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=test_headers)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    response_data = response.json()
                    print(f"   Response: {json.dumps(response_data, indent=2, ensure_ascii=False)}")
                    return True, response_data
                except:
                    return True, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_data = response.json()
                    print(f"   Error: {json.dumps(error_data, indent=2, ensure_ascii=False)}")
                except:
                    print(f"   Error: {response.text}")
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_health_check(self):
        """Test health endpoint"""
        success, response = self.run_test(
            "Health Check",
            "GET",
            "api/health",
            200
        )
        return success

    def test_reception_points(self):
        """Test reception points endpoint"""
        success, response = self.run_test(
            "Get Reception Points",
            "GET",
            "api/reception-points",
            200
        )
        if success and 'points' in response:
            expected_points = ["Московская", "Гоголя", "Шевелюха", "Гагарина", "Кузнечиха", "Яковлевская"]
            actual_points = response['points']
            if set(expected_points) == set(actual_points):
                print(f"✅ All expected reception points found: {actual_points}")
                return True
            else:
                print(f"❌ Reception points mismatch. Expected: {expected_points}, Got: {actual_points}")
                return False
        return success

    def test_login(self, username, password, reception_point):
        """Test login and get token"""
        success, response = self.run_test(
            f"Login - {username}",
            "POST",
            "api/login",
            200,
            data={"username": username, "password": password, "reception_point": reception_point}
        )
        if success and 'access_token' in response:
            self.token = response['access_token']
            self.current_user = response['user']
            print(f"✅ Login successful for {username} with role {self.current_user['role']}")
            return True
        return False

    def test_invalid_login(self):
        """Test invalid login credentials"""
        success, response = self.run_test(
            "Invalid Login",
            "POST",
            "api/login",
            401,
            data={"username": "invalid", "password": "invalid", "reception_point": "Московская"}
        )
        return success

    def test_get_daily_record(self, reception_point, date):
        """Test getting daily record"""
        success, response = self.run_test(
            f"Get Daily Record - {reception_point}/{date}",
            "GET",
            f"api/daily-record/{reception_point}/{date}",
            200
        )
        if success:
            required_fields = ['id', 'reception_point', 'date', 'money_start', 'metal_start', 'money_end', 'metal_end']
            missing_fields = [field for field in required_fields if field not in response]
            if missing_fields:
                print(f"❌ Missing required fields: {missing_fields}")
                return False
            else:
                print(f"✅ Daily record has all required fields")
                return True, response
        return False, {}

    def test_update_daily_record(self, reception_point, date, record_data):
        """Test updating daily record"""
        success, response = self.run_test(
            f"Update Daily Record - {reception_point}/{date}",
            "PUT",
            f"api/daily-record/{reception_point}/{date}",
            200,
            data=record_data
        )
        return success

    def test_get_daily_records_list(self, reception_point):
        """Test getting list of daily records"""
        success, response = self.run_test(
            f"Get Daily Records List - {reception_point}",
            "GET",
            f"api/daily-records/{reception_point}",
            200
        )
        if success and 'records' in response:
            print(f"✅ Found {len(response['records'])} daily records")
            return True, response['records']
        return False, []

    def test_unauthorized_access(self):
        """Test access without token"""
        old_token = self.token
        self.token = None
        
        success, response = self.run_test(
            "Unauthorized Access",
            "GET",
            f"api/daily-record/Московская/{datetime.now().strftime('%Y-%m-%d')}",
            401
        )
        
        self.token = old_token
        return success

    def test_role_based_access(self):
        """Test role-based access control"""
        if not self.current_user:
            print("❌ No current user for role-based testing")
            return False

        # Test access to different reception point (should fail for regular users)
        if self.current_user['role'] == 'user':
            different_point = "Гоголя" if self.current_user['reception_point'] == "Московская" else "Московская"
            success, response = self.run_test(
                f"Access Different Reception Point - {different_point}",
                "GET",
                f"api/daily-record/{different_point}/{datetime.now().strftime('%Y-%m-%d')}",
                403
            )
            return success
        else:
            print("✅ Admin/Accountant can access any reception point")
            return True

def main():
    print("🚀 Starting Metal Records API Testing...")
    print("=" * 60)
    
    # Setup
    tester = MetalRecordsAPITester()
    today = datetime.now().strftime('%Y-%m-%d')
    
    # Test 1: Health Check
    print("\n📋 PHASE 1: Basic API Health")
    if not tester.test_health_check():
        print("❌ Health check failed, stopping tests")
        return 1

    # Test 2: Reception Points
    if not tester.test_reception_points():
        print("❌ Reception points test failed")
        return 1

    # Test 3: Authentication Tests
    print("\n📋 PHASE 2: Authentication Testing")
    
    # Test invalid login
    if not tester.test_invalid_login():
        print("❌ Invalid login test failed")
        return 1

    # Test valid logins for different roles
    test_accounts = [
        ("admin", "admin123", "Московская"),
        ("accountant", "accountant123", "Московская"),
        ("user_московская", "user123", "Московская")
    ]

    login_results = {}
    for username, password, reception_point in test_accounts:
        if tester.test_login(username, password, reception_point):
            login_results[username] = True
            
            # Test unauthorized access
            if not tester.test_unauthorized_access():
                print(f"❌ Unauthorized access test failed for {username}")
                
            # Test role-based access
            if not tester.test_role_based_access():
                print(f"❌ Role-based access test failed for {username}")
        else:
            login_results[username] = False
            print(f"❌ Login failed for {username}")

    # Test 4: Daily Records Operations (using admin account)
    print("\n📋 PHASE 3: Daily Records Operations")
    
    # Login as admin for comprehensive testing
    if not tester.test_login("admin", "admin123", "Московская"):
        print("❌ Admin login failed, cannot test daily records")
        return 1

    # Test getting daily record (should create if not exists)
    success, daily_record = tester.test_get_daily_record("Московская", today)
    if not success:
        print("❌ Get daily record failed")
        return 1

    # Test updating daily record
    if daily_record:
        # Add some test data
        updated_record = daily_record.copy()
        updated_record['money_start'] = 1000.0
        updated_record['metal_start'] = [
            {"name": "Чугун", "weight_kg": 100.0, "cost_rub": 5000.0},
            {"name": "Медь", "weight_kg": 50.0, "cost_rub": 15000.0}
        ]
        updated_record['expenses'] = [
            {"description": "Тестовый расход", "amount": 500.0}
        ]
        
        if not tester.test_update_daily_record("Московская", today, updated_record):
            print("❌ Update daily record failed")
            return 1

    # Test getting list of daily records
    success, records_list = tester.test_get_daily_records_list("Московская")
    if not success:
        print("❌ Get daily records list failed")
        return 1

    # Test 5: Cross-Reception Point Access
    print("\n📋 PHASE 4: Cross-Reception Point Testing")
    
    # Test with different reception points
    other_points = ["Гоголя", "Шевелюха"]
    for point in other_points:
        success, record = tester.test_get_daily_record(point, today)
        if success:
            print(f"✅ Successfully accessed {point}")
        else:
            print(f"❌ Failed to access {point}")

    # Final Results
    print("\n" + "=" * 60)
    print("📊 FINAL TEST RESULTS")
    print("=" * 60)
    print(f"Total Tests Run: {tester.tests_run}")
    print(f"Tests Passed: {tester.tests_passed}")
    print(f"Tests Failed: {tester.tests_run - tester.tests_passed}")
    print(f"Success Rate: {(tester.tests_passed / tester.tests_run * 100):.1f}%")
    
    print("\n📋 Login Results:")
    for username, success in login_results.items():
        status = "✅ Success" if success else "❌ Failed"
        print(f"  {username}: {status}")

    if tester.tests_passed == tester.tests_run:
        print("\n🎉 All tests passed! Backend API is working correctly.")
        return 0
    else:
        print(f"\n⚠️  {tester.tests_run - tester.tests_passed} tests failed. Please check the issues above.")
        return 1

if __name__ == "__main__":
    sys.exit(main())