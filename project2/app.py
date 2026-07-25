import os
import secrets
import hashlib
from functools import wraps
from flask import Flask, request, jsonify, render_template, send_from_directory, g
from database import get_db, init_db

app = Flask(__name__, template_folder='templates', static_folder='static')
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', secrets.token_hex(32))

# Ensure database is initialized
init_db()

# Password hashing utilities
def hash_password(password, salt=None):
    if not salt:
        salt = secrets.token_hex(16)
    pw_hash = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt.encode('utf-8'), 100000)
    return pw_hash.hex(), salt

def verify_password(password, hash_to_check, salt):
    pw_hash, _ = hash_password(password, salt)
    return secrets.compare_digest(pw_hash, hash_to_check)

# Decorators for auth
def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        token = None
        auth_header = request.headers.get('Authorization')
        if auth_header and auth_header.startswith('Bearer '):
            token = auth_header.split(' ')[1]
            
        if not token:
            return jsonify({'error': 'Unauthorized: Token is missing'}), 401
            
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute('''
            SELECT u.* FROM users u
            JOIN sessions s ON u.id = s.user_id
            WHERE s.token = ?
        ''', (token,))
        user = cursor.fetchone()
        conn.close()
        
        if not user:
            return jsonify({'error': 'Unauthorized: Session is invalid or expired'}), 401
            
        g.user = user
        g.token = token
        return f(*args, **kwargs)
    return decorated_function

def role_required(role):
    def decorator(f):
        @wraps(f)
        def decorated_function(*args, **kwargs):
            if not hasattr(g, 'user') or g.user['role'] != role:
                return jsonify({'error': f'Forbidden: Requires {role} role'}), 403
            return f(*args, **kwargs)
        return decorated_function
    return decorator

# --- Static Frontend Serving ---
@app.route('/')
def home():
    return render_template('index.html')

# Serve static files explicitly if needed (Flask does this automatically via /static/)
@app.route('/static/<path:path>')
def serve_static(path):
    return send_from_directory('static', path)

# --- Authentication APIs ---

@app.route('/api/auth/register', methods=['POST'])
def register():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')
    role = data.get('role', '') # 'seeker' or 'employer'
    name = data.get('name', '').strip()
    
    if not email or not password or not role or not name:
        return jsonify({'error': 'All fields (name, email, password, role) are required'}), 400
        
    if role not in ('seeker', 'employer'):
        return jsonify({'error': 'Invalid role. Must be seeker or employer'}), 400
        
    if len(password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters long'}), 400
        
    conn = get_db()
    cursor = conn.cursor()
    
    # Check if user exists
    cursor.execute('SELECT id FROM users WHERE email = ?', (email,))
    if cursor.fetchone():
        conn.close()
        return jsonify({'error': 'A user with this email already exists'}), 400
        
    # Create user
    pwd_hash, salt = hash_password(password)
    try:
        cursor.execute(
            'INSERT INTO users (email, password_hash, salt, role) VALUES (?, ?, ?, ?)',
            (email, pwd_hash, salt, role)
        )
        user_id = cursor.lastrowid
        
        # Create empty profile
        cursor.execute(
            'INSERT INTO profiles (user_id, name, email) VALUES (?, ?, ?)',
            (user_id, name, email)
        )
        
        # Log user in (create token)
        token = secrets.token_hex(32)
        cursor.execute('INSERT INTO sessions (token, user_id) VALUES (?, ?)', (token, user_id))
        
        conn.commit()
        conn.close()
        
        return jsonify({
            'token': token,
            'role': role,
            'user': {
                'id': user_id,
                'email': email,
                'name': name
            }
        }), 201
    except Exception as e:
        conn.rollback()
        conn.close()
        return jsonify({'error': f'Database error: {str(e)}'}), 500

@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')
    
    if not email or not password:
        return jsonify({'error': 'Email and password are required'}), 400
        
    conn = get_db()
    cursor = conn.cursor()
    
    cursor.execute('SELECT * FROM users WHERE email = ?', (email,))
    user = cursor.fetchone()
    
    if not user or not verify_password(password, user['password_hash'], user['salt']):
        conn.close()
        return jsonify({'error': 'Invalid email or password'}), 401
        
    # Get profile name
    cursor.execute('SELECT name FROM profiles WHERE user_id = ?', (user['id'],))
    profile = cursor.fetchone()
    name = profile['name'] if profile else 'User'
    
    # Generate token
    token = secrets.token_hex(32)
    cursor.execute('INSERT INTO sessions (token, user_id) VALUES (?, ?)', (token, user['id']))
    
    conn.commit()
    conn.close()
    
    return jsonify({
        'token': token,
        'role': user['role'],
        'user': {
            'id': user['id'],
            'email': user['email'],
            'name': name
        }
    })

@app.route('/api/auth/me', methods=['GET'])
@login_required
def get_me():
    conn = get_db()
    cursor = conn.cursor()
    
    cursor.execute('SELECT name, email, phone, bio, skills, experience, website, avatar_url FROM profiles WHERE user_id = ?', (g.user['id'],))
    profile = cursor.fetchone()
    conn.close()
    
    profile_dict = dict(profile) if profile else {}
    
    return jsonify({
        'id': g.user['id'],
        'email': g.user['email'],
        'role': g.user['role'],
        'profile': profile_dict
    })

@app.route('/api/auth/logout', methods=['POST'])
@login_required
def logout():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('DELETE FROM sessions WHERE token = ?', (g.token,))
    conn.commit()
    conn.close()
    return jsonify({'message': 'Logged out successfully'})

# --- Profile APIs ---

@app.route('/api/profiles/me', methods=['PUT'])
@login_required
def update_profile():
    data = request.get_json() or {}
    name = data.get('name', '').strip()
    phone = data.get('phone', '').strip()
    bio = data.get('bio', '').strip()
    skills = data.get('skills', '').strip()
    experience = data.get('experience', '').strip()
    website = data.get('website', '').strip()
    avatar_url = data.get('avatar_url', '').strip()
    
    if not name:
        return jsonify({'error': 'Name is required'}), 400
        
    conn = get_db()
    cursor = conn.cursor()
    
    try:
        cursor.execute('''
            UPDATE profiles 
            SET name = ?, phone = ?, bio = ?, skills = ?, experience = ?, website = ?, avatar_url = ?
            WHERE user_id = ?
        ''', (name, phone, bio, skills, experience, website, avatar_url, g.user['id']))
        conn.commit()
        conn.close()
        return jsonify({'message': 'Profile updated successfully'})
    except Exception as e:
        conn.rollback()
        conn.close()
        return jsonify({'error': f'Database error: {str(e)}'}), 500

# --- Job Listings APIs ---

@app.route('/api/jobs', methods=['GET'])
def list_jobs():
    query = request.args.get('query', '').strip()
    location = request.args.get('location', '').strip()
    job_type = request.args.get('job_type', '').strip()
    
    conn = get_db()
    cursor = conn.cursor()
    
    # Standard query to select jobs along with employer company profile details
    sql = '''
        SELECT j.*, p.name as company_name, p.website as company_website, p.avatar_url as company_logo
        FROM jobs j
        JOIN profiles p ON j.employer_id = p.user_id
        WHERE j.is_filled = 0
    '''
    params = []
    
    if query:
        sql += ' AND (j.title LIKE ? OR j.description LIKE ? OR j.requirements LIKE ?)'
        like_query = f'%{query}%'
        params.extend([like_query, like_query, like_query])
        
    if location:
        sql += ' AND j.location LIKE ?'
        params.append(f'%{location}%')
        
    if job_type:
        sql += ' AND j.job_type = ?'
        params.append(job_type)
        
    sql += ' ORDER BY j.created_at DESC'
    
    cursor.execute(sql, params)
    jobs = cursor.fetchall()
    
    # If the user is logged in as an employer, show their OWN jobs even if filled
    # But wait, this endpoint is for public search. We will have a separate employer list.
    
    conn.close()
    return jsonify([dict(job) for job in jobs])

@app.route('/api/jobs/my-listings', methods=['GET'])
@login_required
@role_required('employer')
def list_my_jobs():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT j.*, COUNT(a.id) as applicant_count
        FROM jobs j
        LEFT JOIN applications a ON j.id = a.job_id
        WHERE j.employer_id = ?
        GROUP BY j.id
        ORDER BY j.created_at DESC
    ''', (g.user['id'],))
    jobs = cursor.fetchall()
    conn.close()
    return jsonify([dict(job) for job in jobs])

@app.route('/api/jobs', methods=['POST'])
@login_required
@role_required('employer')
def create_job():
    data = request.get_json() or {}
    title = data.get('title', '').strip()
    description = data.get('description', '').strip()
    requirements = data.get('requirements', '').strip()
    location = data.get('location', '').strip()
    job_type = data.get('job_type', '').strip()
    salary = data.get('salary', '').strip()
    deadline = data.get('deadline', '').strip()
    
    if not title or not description or not requirements or not location or not job_type:
        return jsonify({'error': 'Title, description, requirements, location, and job type are required'}), 400
        
    conn = get_db()
    cursor = conn.cursor()
    
    try:
        cursor.execute('''
            INSERT INTO jobs (employer_id, title, description, requirements, location, job_type, salary, deadline)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ''', (g.user['id'], title, description, requirements, location, job_type, salary, deadline))
        job_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return jsonify({'message': 'Job created successfully', 'job_id': job_id}), 201
    except Exception as e:
        conn.rollback()
        conn.close()
        return jsonify({'error': f'Database error: {str(e)}'}), 500

@app.route('/api/jobs/<int:job_id>', methods=['PUT'])
@login_required
@role_required('employer')
def update_job(job_id):
    data = request.get_json() or {}
    title = data.get('title', '').strip()
    description = data.get('description', '').strip()
    requirements = data.get('requirements', '').strip()
    location = data.get('location', '').strip()
    job_type = data.get('job_type', '').strip()
    salary = data.get('salary', '').strip()
    deadline = data.get('deadline', '').strip()
    
    if not title or not description or not requirements or not location or not job_type:
        return jsonify({'error': 'Title, description, requirements, location, and job type are required'}), 400
        
    conn = get_db()
    cursor = conn.cursor()
    
    # Check ownership
    cursor.execute('SELECT employer_id FROM jobs WHERE id = ?', (job_id,))
    job = cursor.fetchone()
    if not job:
        conn.close()
        return jsonify({'error': 'Job not found'}), 404
        
    if job['employer_id'] != g.user['id']:
        conn.close()
        return jsonify({'error': 'Forbidden: You can only edit your own listings'}), 403
        
    try:
        cursor.execute('''
            UPDATE jobs
            SET title = ?, description = ?, requirements = ?, location = ?, job_type = ?, salary = ?, deadline = ?
            WHERE id = ?
        ''', (title, description, requirements, location, job_type, salary, deadline, job_id))
        conn.commit()
        conn.close()
        return jsonify({'message': 'Job updated successfully'})
    except Exception as e:
        conn.rollback()
        conn.close()
        return jsonify({'error': f'Database error: {str(e)}'}), 500

@app.route('/api/jobs/<int:job_id>', methods=['DELETE'])
@login_required
@role_required('employer')
def delete_job(job_id):
    conn = get_db()
    cursor = conn.cursor()
    
    # Check ownership
    cursor.execute('SELECT employer_id FROM jobs WHERE id = ?', (job_id,))
    job = cursor.fetchone()
    if not job:
        conn.close()
        return jsonify({'error': 'Job not found'}), 404
        
    if job['employer_id'] != g.user['id']:
        conn.close()
        return jsonify({'error': 'Forbidden: You can only delete your own listings'}), 403
        
    try:
        cursor.execute('DELETE FROM jobs WHERE id = ?', (job_id,))
        conn.commit()
        conn.close()
        return jsonify({'message': 'Job deleted successfully'})
    except Exception as e:
        conn.rollback()
        conn.close()
        return jsonify({'error': f'Database error: {str(e)}'}), 500

@app.route('/api/jobs/<int:job_id>/fill', methods=['POST'])
@login_required
@role_required('employer')
def mark_job_filled(job_id):
    data = request.get_json() or {}
    is_filled = data.get('is_filled', 1) # 1 for filled, 0 for active
    
    conn = get_db()
    cursor = conn.cursor()
    
    cursor.execute('SELECT employer_id FROM jobs WHERE id = ?', (job_id,))
    job = cursor.fetchone()
    if not job:
        conn.close()
        return jsonify({'error': 'Job not found'}), 404
        
    if job['employer_id'] != g.user['id']:
        conn.close()
        return jsonify({'error': 'Forbidden: You can only update your own listings'}), 403
        
    try:
        cursor.execute('UPDATE jobs SET is_filled = ? WHERE id = ?', (is_filled, job_id))
        conn.commit()
        conn.close()
        status_str = "filled" if is_filled else "active"
        return jsonify({'message': f'Job marked as {status_str}'})
    except Exception as e:
        conn.rollback()
        conn.close()
        return jsonify({'error': f'Database error: {str(e)}'}), 500

# --- Applications APIs ---

@app.route('/api/jobs/<int:job_id>/apply', methods=['POST'])
@login_required
@role_required('seeker')
def apply_to_job(job_id):
    data = request.get_json() or {}
    cover_letter = data.get('cover_letter', '').strip()
    
    if not cover_letter:
        return jsonify({'error': 'Cover letter is required'}), 400
        
    conn = get_db()
    cursor = conn.cursor()
    
    # Check if job exists and is active
    cursor.execute('SELECT title, is_filled FROM jobs WHERE id = ?', (job_id,))
    job = cursor.fetchone()
    if not job:
        conn.close()
        return jsonify({'error': 'Job not found'}), 404
    if job['is_filled']:
        conn.close()
        return jsonify({'error': 'This job has already been filled'}), 400
        
    # Check if already applied
    cursor.execute('SELECT id FROM applications WHERE job_id = ? AND seeker_id = ?', (job_id, g.user['id']))
    if cursor.fetchone():
        conn.close()
        return jsonify({'error': 'You have already applied for this job'}), 400
        
    try:
        cursor.execute(
            'INSERT INTO applications (job_id, seeker_id, cover_letter) VALUES (?, ?, ?)',
            (job_id, g.user['id'], cover_letter)
        )
        conn.commit()
        conn.close()
        return jsonify({'message': 'Application submitted successfully'}), 201
    except Exception as e:
        conn.rollback()
        conn.close()
        return jsonify({'error': f'Database error: {str(e)}'}), 500

@app.route('/api/applications/seeker', methods=['GET'])
@login_required
@role_required('seeker')
def list_seeker_applications():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT a.id as application_id, a.cover_letter, a.status, a.created_at as applied_at,
               j.id as job_id, j.title, j.location, j.job_type, j.salary,
               p.name as company_name, p.avatar_url as company_logo
        FROM applications a
        JOIN jobs j ON a.job_id = j.id
        JOIN profiles p ON j.employer_id = p.user_id
        WHERE a.seeker_id = ?
        ORDER BY a.created_at DESC
    ''', (g.user['id'],))
    applications = cursor.fetchall()
    conn.close()
    return jsonify([dict(app) for app in applications])

@app.route('/api/jobs/<int:job_id>/applicants', methods=['GET'])
@login_required
@role_required('employer')
def list_job_applicants(job_id):
    conn = get_db()
    cursor = conn.cursor()
    
    # Verify job ownership
    cursor.execute('SELECT employer_id, title FROM jobs WHERE id = ?', (job_id,))
    job = cursor.fetchone()
    if not job:
        conn.close()
        return jsonify({'error': 'Job not found'}), 404
        
    if job['employer_id'] != g.user['id']:
        conn.close()
        return jsonify({'error': 'Forbidden: You can only view applicants for your own listings'}), 403
        
    cursor.execute('''
        SELECT a.id as application_id, a.cover_letter, a.status, a.created_at as applied_at,
               u.email as seeker_email,
               p.name as seeker_name, p.phone as seeker_phone, p.bio as seeker_bio,
               p.skills as seeker_skills, p.experience as seeker_experience,
               p.website as seeker_website, p.avatar_url as seeker_avatar
        FROM applications a
        JOIN users u ON a.seeker_id = u.id
        JOIN profiles p ON a.seeker_id = p.user_id
        WHERE a.job_id = ?
        ORDER BY a.created_at DESC
    ''', (job_id,))
    applicants = cursor.fetchall()
    conn.close()
    return jsonify({
        'job_title': job['title'],
        'applicants': [dict(applicant) for applicant in applicants]
    })

@app.route('/api/applications/<int:app_id>/status', methods=['PUT'])
@login_required
@role_required('employer')
def update_application_status(app_id):
    data = request.get_json() or {}
    status = data.get('status', '').strip().lower()
    
    if status not in ('pending', 'reviewing', 'interviewing', 'accepted', 'rejected'):
        return jsonify({'error': 'Invalid application status'}), 400
        
    conn = get_db()
    cursor = conn.cursor()
    
    # Check application existence and job ownership
    cursor.execute('''
        SELECT a.id, j.employer_id 
        FROM applications a
        JOIN jobs j ON a.job_id = j.id
        WHERE a.id = ?
    ''', (app_id,))
    app_info = cursor.fetchone()
    
    if not app_info:
        conn.close()
        return jsonify({'error': 'Application not found'}), 404
        
    if app_info['employer_id'] != g.user['id']:
        conn.close()
        return jsonify({'error': 'Forbidden: You can only update applicants for your own listings'}), 403
        
    try:
        cursor.execute('UPDATE applications SET status = ? WHERE id = ?', (status, app_id))
        conn.commit()
        conn.close()
        return jsonify({'message': f'Application status updated to {status}'})
    except Exception as e:
        conn.rollback()
        conn.close()
        return jsonify({'error': f'Database error: {str(e)}'}), 500

if __name__ == '__main__':
    # Start local dev server
    app.run(host='0.0.0.0', port=5000, debug=True)
