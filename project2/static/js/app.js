// NovaCareer - Global Application State & Main Controller

const App = {
    // Application State
    state: {
        token: localStorage.getItem('nc_token') || null,
        role: localStorage.getItem('nc_role') || null, // 'seeker' or 'employer'
        user: null, // Profile information
        currentView: 'landing', // 'landing' or 'dashboard'
        activeJobs: [] // Cached jobs for instant filtering
    },

    // Initialize application
    init() {
        this.cacheDOM();
        this.bindEvents();
        this.checkAuth();
        this.loadPublicJobs();
    },

    // Cache DOM Elements
    cacheDOM() {
        // Navigation
        this.navLogo = document.getElementById('nav-logo-btn');
        this.navSearchBtn = document.getElementById('nav-search-btn');
        this.navDashboardBtn = document.getElementById('nav-dashboard-btn');
        this.navLoginBtn = document.getElementById('nav-login-btn');
        this.navUserMenu = document.getElementById('nav-user-menu');
        this.navUserAvatar = document.getElementById('nav-user-avatar');
        this.navUserName = document.getElementById('nav-user-name');
        this.navLogoutBtn = document.getElementById('nav-logout-btn');

        // Views
        this.views = {
            landing: document.getElementById('landing-view'),
            dashboard: document.getElementById('dashboard-view')
        };

        // Modals
        this.modals = {
            auth: document.getElementById('auth-modal'),
            profileEdit: document.getElementById('profile-edit-modal'),
            jobForm: document.getElementById('job-form-modal'),
            jobDetail: document.getElementById('job-detail-modal')
        };

        // Modal Closes
        this.authModalClose = document.getElementById('auth-modal-close');
        this.profileEditClose = document.getElementById('profile-edit-close');
        this.jobFormClose = document.getElementById('job-form-close');
        this.jobDetailClose = document.getElementById('job-detail-close');

        // Auth Tabs & Forms
        this.authTabLogin = document.getElementById('auth-tab-login');
        this.authTabRegister = document.getElementById('auth-tab-register');
        this.loginForm = document.getElementById('login-form');
        this.registerForm = document.getElementById('register-form');
        
        // Registration role selector
        this.rolePillSeeker = document.getElementById('role-pill-seeker');
        this.rolePillEmployer = document.getElementById('role-pill-employer');
        this.registerRole = 'seeker'; // Default role

        // Toast Container
        this.toastContainer = document.getElementById('toast-container');
        
        // Profile Edit Form
        this.profileEditForm = document.getElementById('profile-edit-form');
    },

    // Bind Event Listeners
    bindEvents() {
        // Nav actions
        this.navLogo.addEventListener('click', (e) => { e.preventDefault(); this.switchView('landing'); });
        this.navSearchBtn.addEventListener('click', () => this.switchView('landing'));
        this.navDashboardBtn.addEventListener('click', () => this.switchView('dashboard'));
        this.navLoginBtn.addEventListener('click', () => this.openModal('auth'));
        this.navLogoutBtn.addEventListener('click', () => this.handleLogout());

        // Close modals on overlay click or X click
        Object.keys(this.modals).forEach(key => {
            const modal = this.modals[key];
            modal.addEventListener('click', (e) => {
                if (e.target === modal) this.closeModal(key);
            });
        });

        this.authModalClose.addEventListener('click', () => this.closeModal('auth'));
        this.profileEditClose.addEventListener('click', () => this.closeModal('profileEdit'));
        this.jobFormClose.addEventListener('click', () => this.closeModal('jobForm'));
        this.jobDetailClose.addEventListener('click', () => this.closeModal('jobDetail'));

        // Auth Modal Toggling
        this.authTabLogin.addEventListener('click', () => this.toggleAuthTab('login'));
        this.authTabRegister.addEventListener('click', () => this.toggleAuthTab('register'));
        
        this.rolePillSeeker.addEventListener('click', () => this.setRegisterRole('seeker'));
        this.rolePillEmployer.addEventListener('click', () => this.setRegisterRole('employer'));

        // Forms Submissions
        this.loginForm.addEventListener('submit', (e) => this.handleLogin(e));
        this.registerForm.addEventListener('submit', (e) => this.handleRegister(e));
        this.profileEditForm.addEventListener('submit', (e) => this.handleProfileSave(e));
        
        // Trigger profile edit
        document.getElementById('edit-profile-trigger-btn').addEventListener('click', () => this.openProfileEditModal());
    },

    // --- Core API fetch wrapper ---
    async apiFetch(url, options = {}) {
        const headers = {
            'Content-Type': 'application/json',
            ...(options.headers || {})
        };

        if (this.state.token) {
            headers['Authorization'] = `Bearer ${this.state.token}`;
        }

        const config = {
            ...options,
            headers
        };

        try {
            const response = await fetch(url, config);
            const data = await response.json();
            
            if (!response.ok) {
                throw new Error(data.error || 'Something went wrong');
            }
            return data;
        } catch (error) {
            console.error(`API Fetch Error [${url}]:`, error.message);
            throw error;
        }
    },

    // --- Authentication and State management ---
    async checkAuth() {
        if (!this.state.token) {
            this.updateUIForGuest();
            return;
        }

        try {
            const data = await this.apiFetch('/api/auth/me');
            this.state.user = data;
            this.updateUIForUser();
        } catch (error) {
            this.showToast('Session expired, please sign in again.', 'error');
            this.handleLogout();
        }
    },

    updateUIForGuest() {
        this.navLoginBtn.style.display = 'inline-flex';
        this.navUserMenu.style.display = 'none';
        this.navDashboardBtn.style.display = 'none';
        this.state.user = null;
        this.state.token = null;
        this.state.role = null;
        localStorage.removeItem('nc_token');
        localStorage.removeItem('nc_role');
        
        if (this.state.currentView === 'dashboard') {
            this.switchView('landing');
        }
    },

    updateUIForUser() {
        this.navLoginBtn.style.display = 'none';
        this.navUserMenu.style.display = 'flex';
        this.navDashboardBtn.style.display = 'inline-flex';
        
        const profile = this.state.user.profile || {};
        this.navUserName.textContent = profile.name || this.state.user.email;
        this.navUserAvatar.src = profile.avatar_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=80&h=80';
        
        // Show role indicators in dashboard side panel
        const sideDisplayName = document.getElementById('profile-display-name');
        const sideDisplayEmail = document.getElementById('profile-display-email');
        const sideDisplayPhone = document.getElementById('profile-display-phone');
        const sideDisplayWebsite = document.getElementById('profile-display-website');
        const sideRoleBadge = document.getElementById('profile-role-badge');
        const sideAvatar = document.getElementById('profile-avatar-img');

        sideDisplayName.textContent = profile.name || 'Anonymous';
        sideDisplayEmail.textContent = profile.email || this.state.user.email;
        sideDisplayPhone.textContent = profile.phone || 'No phone listed';
        sideAvatar.src = profile.avatar_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&h=150';
        
        if (profile.website) {
            sideDisplayWebsite.href = profile.website;
            sideDisplayWebsite.textContent = profile.website.replace(/^https?:\/\/(www\.)?/, '');
            sideDisplayWebsite.style.display = 'inline';
        } else {
            sideDisplayWebsite.removeAttribute('href');
            sideDisplayWebsite.textContent = 'No website listed';
        }

        sideRoleBadge.textContent = this.state.user.role;
        sideRoleBadge.className = `profile-role-badge profile-role-${this.state.user.role}`;
        
        // Toggle view containers inside dashboard
        if (this.state.user.role === 'seeker') {
            document.getElementById('seeker-workspace').style.display = 'block';
            document.getElementById('employer-workspace').style.display = 'none';
        } else {
            document.getElementById('seeker-workspace').style.display = 'none';
            document.getElementById('employer-workspace').style.display = 'block';
        }
    },

    async handleLogin(e) {
        e.preventDefault();
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;

        try {
            const data = await this.apiFetch('/api/auth/login', {
                method: 'POST',
                body: JSON.stringify({ email, password })
            });

            this.state.token = data.token;
            this.state.role = data.role;
            localStorage.setItem('nc_token', data.token);
            localStorage.setItem('nc_role', data.role);

            this.showToast(`Welcome back, ${data.user.name}!`);
            this.closeModal('auth');
            await this.checkAuth();
            this.switchView('dashboard');
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    },

    async handleRegister(e) {
        e.preventDefault();
        const name = document.getElementById('register-name').value;
        const email = document.getElementById('register-email').value;
        const password = document.getElementById('register-password').value;
        const role = this.registerRole;

        try {
            const data = await this.apiFetch('/api/auth/register', {
                method: 'POST',
                body: JSON.stringify({ name, email, password, role })
            });

            this.state.token = data.token;
            this.state.role = data.role;
            localStorage.setItem('nc_token', data.token);
            localStorage.setItem('nc_role', data.role);

            this.showToast('Account created successfully!');
            this.closeModal('auth');
            await this.checkAuth();
            this.switchView('dashboard');
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    },

    async handleLogout() {
        try {
            await this.apiFetch('/api/auth/logout', { method: 'POST' });
        } catch (error) {
            console.error('Logout error on server:', error);
        }
        
        this.updateUIForGuest();
        this.showToast('You have been logged out.');
    },

    // --- Modal Controls ---
    openModal(modalKey) {
        const modal = this.modals[modalKey];
        if (modal) {
            modal.classList.add('active');
            document.body.style.overflow = 'hidden';
        }
    },

    closeModal(modalKey) {
        const modal = this.modals[modalKey];
        if (modal) {
            modal.classList.remove('active');
            document.body.style.overflow = '';
        }
    },

    toggleAuthTab(tab) {
        if (tab === 'login') {
            this.authTabLogin.classList.add('active');
            this.authTabRegister.classList.remove('active');
            this.loginForm.style.display = 'block';
            this.registerForm.style.display = 'none';
        } else {
            this.authTabLogin.classList.remove('active');
            this.authTabRegister.classList.add('active');
            this.loginForm.style.display = 'none';
            this.registerForm.style.display = 'block';
        }
    },

    setRegisterRole(role) {
        this.registerRole = role;
        if (role === 'seeker') {
            this.rolePillSeeker.classList.add('active');
            this.rolePillEmployer.classList.remove('active');
        } else {
            this.rolePillSeeker.classList.remove('active');
            this.rolePillEmployer.classList.add('active');
        }
    },

    // Profile Modal edit loading
    openProfileEditModal() {
        if (!this.state.user) return;
        const profile = this.state.user.profile || {};
        
        document.getElementById('edit-profile-name').value = profile.name || '';
        document.getElementById('edit-profile-phone').value = profile.phone || '';
        document.getElementById('edit-profile-website').value = profile.website || '';
        document.getElementById('edit-profile-avatar').value = profile.avatar_url || '';
        document.getElementById('edit-profile-bio').value = profile.bio || '';
        
        const seekerFields = document.getElementById('edit-profile-seeker-fields');
        if (this.state.user.role === 'seeker') {
            seekerFields.style.display = 'block';
            document.getElementById('edit-profile-skills').value = profile.skills || '';
            document.getElementById('edit-profile-experience').value = profile.experience || '';
        } else {
            seekerFields.style.display = 'none';
        }
        
        this.openModal('profileEdit');
    },

    async handleProfileSave(e) {
        e.preventDefault();
        const payload = {
            name: document.getElementById('edit-profile-name').value,
            phone: document.getElementById('edit-profile-phone').value,
            website: document.getElementById('edit-profile-website').value,
            avatar_url: document.getElementById('edit-profile-avatar').value,
            bio: document.getElementById('edit-profile-bio').value
        };

        if (this.state.user.role === 'seeker') {
            payload.skills = document.getElementById('edit-profile-skills').value;
            payload.experience = document.getElementById('edit-profile-experience').value;
        }

        try {
            await this.apiFetch('/api/profiles/me', {
                method: 'PUT',
                body: JSON.stringify(payload)
            });
            this.showToast('Profile updated successfully!');
            this.closeModal('profileEdit');
            await this.checkAuth();
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    },

    // --- Views navigation ---
    switchView(viewKey) {
        if (viewKey === 'dashboard' && !this.state.token) {
            this.openModal('auth');
            return;
        }

        Object.keys(this.views).forEach(key => {
            if (key === viewKey) {
                this.views[key].classList.add('active');
            } else {
                this.views[key].classList.remove('active');
            }
        });

        // Set Nav Tabs Active states
        if (viewKey === 'landing') {
            this.navSearchBtn.classList.add('active');
            this.navDashboardBtn.classList.remove('active');
        } else {
            this.navSearchBtn.classList.remove('active');
            this.navDashboardBtn.classList.add('active');
            // Trigger loading dashboard data
            if (this.state.role === 'seeker') {
                Seeker.loadApplications();
            } else if (this.state.role === 'employer') {
                Employer.loadListings();
            }
        }
        this.state.currentView = viewKey;
    },

    // --- Public Jobs Listing Loader (for search view) ---
    async loadPublicJobs(filters = {}) {
        let url = '/api/jobs';
        const params = new URLSearchParams();
        if (filters.query) params.append('query', filters.query);
        if (filters.location) params.append('location', filters.location);
        if (filters.job_type) params.append('job_type', filters.job_type);
        
        const queryString = params.toString();
        if (queryString) {
            url += `?${queryString}`;
        }

        try {
            const jobs = await this.apiFetch(url);
            this.state.activeJobs = jobs;
            this.renderJobListings(jobs);
        } catch (error) {
            this.showToast('Could not load job listings.', 'error');
        }
    },

    renderJobListings(jobs) {
        const listContainer = document.getElementById('jobs-list-container');
        const countBadge = document.getElementById('jobs-count-badge');
        listContainer.innerHTML = '';
        
        countBadge.textContent = `${jobs.length} opportunit${jobs.length === 1 ? 'y' : 'ies'} found`;

        if (jobs.length === 0) {
            listContainer.innerHTML = `
                <div class="empty-state glass">
                    <i class="fa-solid fa-folder-open"></i>
                    <h3>No listings match your search</h3>
                    <p>Try refining your query, location, or filter tags.</p>
                </div>
            `;
            return;
        }

        jobs.forEach(job => {
            const card = document.createElement('div');
            card.className = 'job-card glass';
            card.innerHTML = `
                <div class="company-logo-container">
                    <img src="${job.company_logo || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=80&h=80'}" class="company-logo-img" alt="Logo">
                </div>
                <div class="job-card-details">
                    <div class="job-card-header">
                        <h3 class="job-card-title">${this.escapeHTML(job.title)}</h3>
                    </div>
                    <div class="job-card-company">${this.escapeHTML(job.company_name)}</div>
                    <div class="job-meta-row">
                        <div class="job-meta-item"><i class="fa-solid fa-location-dot"></i> ${this.escapeHTML(job.location)}</div>
                        <div class="job-meta-item"><i class="fa-solid fa-business-time"></i> ${job.job_type}</div>
                        ${job.salary ? `<div class="job-meta-item"><i class="fa-solid fa-money-bill-wave"></i> ${this.escapeHTML(job.salary)}</div>` : ''}
                    </div>
                    <div class="job-tags">
                        <span class="tag tag-type">${job.job_type}</span>
                        <span class="tag tag-location">${this.escapeHTML(job.location)}</span>
                        ${job.salary ? `<span class="tag tag-salary">${this.escapeHTML(job.salary)}</span>` : ''}
                    </div>
                </div>
                <div class="job-card-actions">
                    <button class="btn btn-primary btn-sm view-details-btn">Details <i class="fa-solid fa-chevron-right"></i></button>
                </div>
            `;

            // Click listener for details modal
            card.querySelector('.view-details-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                this.openJobDetails(job);
            });
            card.addEventListener('click', () => this.openJobDetails(job));

            listContainer.appendChild(card);
        });
    },

    // Show details of a single job
    openJobDetails(job) {
        const body = document.getElementById('job-detail-modal-body');
        const deadlineDate = job.deadline ? new Date(job.deadline).toLocaleDateString() : 'Open';
        
        body.innerHTML = `
            <div class="job-detail-header">
                <h2 class="job-detail-title">${this.escapeHTML(job.title)}</h2>
                <div class="job-detail-company">${this.escapeHTML(job.company_name)}</div>
            </div>
            
            <div class="job-detail-grid">
                <div class="job-detail-item">
                    <h5>Location</h5>
                    <p><i class="fa-solid fa-location-dot" style="color: var(--primary);"></i> ${this.escapeHTML(job.location)}</p>
                </div>
                <div class="job-detail-item">
                    <h5>Job Type</h5>
                    <p><i class="fa-solid fa-business-time" style="color: var(--secondary);"></i> ${job.job_type}</p>
                </div>
                <div class="job-detail-item">
                    <h5>Salary</h5>
                    <p><i class="fa-solid fa-money-bill-wave" style="color: var(--success);"></i> ${this.escapeHTML(job.salary) || 'Not disclosed'}</p>
                </div>
                <div class="job-detail-item">
                    <h5>Deadline</h5>
                    <p><i class="fa-solid fa-calendar-xmark" style="color: var(--danger);"></i> ${deadlineDate}</p>
                </div>
            </div>
            
            <div class="job-detail-content">
                <div class="job-detail-section-title">Job Description</div>
                <div class="job-detail-text">${this.escapeHTML(job.description)}</div>
                
                <div class="job-detail-section-title">Requirements</div>
                <div class="job-detail-text">${this.escapeHTML(job.requirements)}</div>
            </div>
        `;

        // Toggle applicant form based on user state
        const applyContainer = document.getElementById('seeker-apply-container');
        
        if (this.state.token && this.state.role === 'seeker') {
            applyContainer.style.display = 'block';
            
            // Clean/Reset Application Form
            const form = document.getElementById('seeker-apply-form');
            form.reset();
            
            // Clean previous submit events and set new action
            const cleanForm = form.cloneNode(true);
            applyContainer.replaceChild(cleanForm, form);
            
            cleanForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const coverLetter = document.getElementById('apply-cover-letter').value;
                try {
                    await this.apiFetch(`/api/jobs/${job.id}/apply`, {
                        method: 'POST',
                        body: JSON.stringify({ cover_letter: coverLetter })
                    });
                    this.showToast('Application submitted successfully!');
                    this.closeModal('jobDetail');
                } catch (error) {
                    this.showToast(error.message, 'error');
                }
            });
        } else {
            applyContainer.style.display = 'none';
        }

        this.openModal('jobDetail');
    },

    // --- Toast Notifications System ---
    showToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        
        const iconClass = type === 'success' 
            ? 'fa-solid fa-circle-check' 
            : 'fa-solid fa-triangle-exclamation';

        toast.innerHTML = `
            <i class="${iconClass}"></i>
            <span>${message}</span>
        `;

        this.toastContainer.appendChild(toast);

        // Slide out and remove toast after 3s
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(15px) scale(0.95)';
            setTimeout(() => {
                toast.remove();
            }, 300);
        }, 3000);
    },

    // HTML sanitizer to protect against XSS
    escapeHTML(str) {
        if (!str) return '';
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }
};

// Initialize App on DOM Load
window.addEventListener('DOMContentLoaded', () => {
    App.init();
    
    // Bind Filter Sidebar actions
    const searchSubmit = document.getElementById('search-submit-btn');
    const keywordInput = document.getElementById('search-keyword');
    const locationInput = document.getElementById('search-location');
    const typeSelect = document.getElementById('search-type');
    
    const triggerSearch = () => {
        App.loadPublicJobs({
            query: keywordInput.value,
            location: locationInput.value,
            job_type: typeSelect.value
        });
    };

    searchSubmit.addEventListener('click', triggerSearch);
    keywordInput.addEventListener('keypress', (e) => { if(e.key === 'Enter') triggerSearch(); });
    locationInput.addEventListener('keypress', (e) => { if(e.key === 'Enter') triggerSearch(); });
    typeSelect.addEventListener('change', triggerSearch);

    // Sidebar job type checkbox triggers
    const checkboxes = document.querySelectorAll('input[name="filter-job-type"]');
    checkboxes.forEach(cb => {
        cb.addEventListener('change', () => {
            const checkedTypes = Array.from(checkboxes)
                .filter(c => c.checked)
                .map(c => c.value);
            
            if (checkedTypes.length === 0) {
                // If nothing checked, load all based on search bar
                triggerSearch();
            } else {
                // Client-side quick filter on active cached jobs
                const filtered = App.state.activeJobs.filter(job => checkedTypes.includes(job.job_type));
                App.renderJobListings(filtered);
            }
        });
    });
});
