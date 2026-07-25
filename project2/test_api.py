import unittest
import json
import os
import sqlite3
from app import app
from database import init_db, DATABASE_PATH

class JobPortalAPITestCase(unittest.TestCase):
    def setUp(self):
        # Configure app for testing
        app.config['TESTING'] = True
        # Use an in-memory database or a separate test database file
        # To make it simple and separate, let's point DATABASE_PATH to a test database in database.py
        # Actually, since database.py uses a hardcoded database.db path, let's just back up the database.db
        # or delete it for testing if it's new. Let's do tests on a temporary file or keep it simple.
        # Let's inspect database.py's DATABASE_PATH, we can override the module variable!
        import database
        self.orig_db_path = database.DATABASE_PATH
        database.DATABASE_PATH = os.path.join(os.path.dirname(__file__), 'test_database.db')
        import app as app_module
        app_module.DATABASE_PATH = database.DATABASE_PATH
        
        init_db()
        self.client = app.test_client()

    def tearDown(self):
        import database
        # Restore database path
        database.DATABASE_PATH = self.orig_db_path
        # Remove test database
        test_db = os.path.join(os.path.dirname(__file__), 'test_database.db')
        if os.path.exists(test_db):
            try:
                os.remove(test_db)
            except Exception:
                pass

    def test_registration_and_login(self):
        # 1. Register Seeker
        seeker_data = {
            'email': 'seeker@example.com',
            'password': 'password123',
            'role': 'seeker',
            'name': 'John Seeker'
        }
        res = self.client.post('/api/auth/register', 
                               data=json.dumps(seeker_data), 
                               content_type='application/json')
        self.assertEqual(res.status_code, 201)
        data = json.loads(res.data)
        self.assertIn('token', data)
        self.assertEqual(data['role'], 'seeker')
        self.assertEqual(data['user']['email'], 'seeker@example.com')
        
        # 2. Register Employer
        employer_data = {
            'email': 'employer@example.com',
            'password': 'password456',
            'role': 'employer',
            'name': 'Acme Corp'
        }
        res = self.client.post('/api/auth/register', 
                               data=json.dumps(employer_data), 
                               content_type='application/json')
        self.assertEqual(res.status_code, 201)
        employer_token = json.loads(res.data)['token']

        # 3. Login
        login_data = {
            'email': 'seeker@example.com',
            'password': 'password123'
        }
        res = self.client.post('/api/auth/login', 
                               data=json.dumps(login_data), 
                               content_type='application/json')
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data)
        seeker_token = data['token']

        # 4. Get profile (me)
        res = self.client.get('/api/auth/me', headers={'Authorization': f'Bearer {seeker_token}'})
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data)
        self.assertEqual(data['profile']['name'], 'John Seeker')

    def test_job_listings_and_applications(self):
        # Setup users
        # Seeker
        res = self.client.post('/api/auth/register', data=json.dumps({
            'email': 'seeker2@example.com', 'password': 'password123', 'role': 'seeker', 'name': 'Jane Seeker'
        }), content_type='application/json')
        seeker_token = json.loads(res.data)['token']
        
        # Employer
        res = self.client.post('/api/auth/register', data=json.dumps({
            'email': 'employer2@example.com', 'password': 'password456', 'role': 'employer', 'name': 'Tech Corp'
        }), content_type='application/json')
        employer_token = json.loads(res.data)['token']

        # 1. Create Job (Employer)
        job_data = {
            'title': 'Senior Software Engineer',
            'description': 'Develop cutting-edge UI components.',
            'requirements': 'Python, Javascript, CSS',
            'location': 'Remote',
            'job_type': 'Full-time',
            'salary': '$120,000 - $140,000',
            'deadline': '2026-12-31'
        }
        res = self.client.post('/api/jobs', 
                               data=json.dumps(job_data), 
                               headers={'Authorization': f'Bearer {employer_token}'},
                               content_type='application/json')
        self.assertEqual(res.status_code, 201)
        job_id = json.loads(res.data)['job_id']

        # 2. Get Public Jobs
        res = self.client.get('/api/jobs')
        self.assertEqual(res.status_code, 200)
        jobs = json.loads(res.data)
        self.assertEqual(len(jobs), 1)
        self.assertEqual(jobs[0]['title'], 'Senior Software Engineer')

        # 3. Apply to Job (Seeker)
        apply_data = {
            'cover_letter': 'I am highly experienced in Python and CSS.'
        }
        res = self.client.post(f'/api/jobs/{job_id}/apply',
                               data=json.dumps(apply_data),
                               headers={'Authorization': f'Bearer {seeker_token}'},
                               content_type='application/json')
        self.assertEqual(res.status_code, 201)

        # 4. View Seeker Applications
        res = self.client.get('/api/applications/seeker', headers={'Authorization': f'Bearer {seeker_token}'})
        self.assertEqual(res.status_code, 200)
        apps = json.loads(res.data)
        self.assertEqual(len(apps), 1)
        self.assertEqual(apps[0]['status'], 'pending')
        self.assertEqual(apps[0]['title'], 'Senior Software Engineer')
        app_id = apps[0]['application_id']

        # 5. View Job Applicants (Employer)
        res = self.client.get(f'/api/jobs/{job_id}/applicants', headers={'Authorization': f'Bearer {employer_token}'})
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data)
        self.assertEqual(len(data['applicants']), 1)
        self.assertEqual(data['applicants'][0]['seeker_name'], 'Jane Seeker')

        # 6. Update Application Status (Employer)
        status_data = {'status': 'interviewing'}
        res = self.client.put(f'/api/applications/{app_id}/status',
                              data=json.dumps(status_data),
                              headers={'Authorization': f'Bearer {employer_token}'},
                              content_type='application/json')
        self.assertEqual(res.status_code, 200)

        # 7. Re-verify Seeker Applications Status
        res = self.client.get('/api/applications/seeker', headers={'Authorization': f'Bearer {seeker_token}'})
        self.assertEqual(res.status_code, 200)
        apps = json.loads(res.data)
        self.assertEqual(apps[0]['status'], 'interviewing')

if __name__ == '__main__':
    unittest.main()
