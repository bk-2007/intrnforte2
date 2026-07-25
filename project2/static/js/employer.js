// NovaCareer - Employer Workspace Controller

const Employer = {
    // Current job context in the applicant manager
    activeJobIdForApplicants: null,

    // Fetch employer's own listings
    async loadListings() {
        const container = document.getElementById('employer-listings-container');
        container.innerHTML = `
            <div class="empty-state">
                <i class="fa-solid fa-spinner fa-spin"></i>
                <h3>Loading your listings...</h3>
            </div>
        `;

        try {
            const jobs = await App.apiFetch('/api/jobs/my-listings');
            this.renderListings(jobs);
        } catch (error) {
            App.showToast('Failed to load listings.', 'error');
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fa-solid fa-triangle-exclamation" style="color: var(--danger);"></i>
                    <h3>Error Loading Data</h3>
                    <p>Please refresh the page and try again.</p>
                </div>
            `;
        }
    },

    // Render Listings
    renderListings(jobs) {
        const container = document.getElementById('employer-listings-container');
        container.innerHTML = '';

        if (jobs.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fa-solid fa-file-circle-plus"></i>
                    <h3>No Opportunities Posted</h3>
                    <p>Post a job listing to begin receiving applications from qualified seekers.</p>
                </div>
            `;
            return;
        }

        jobs.forEach(job => {
            const row = document.createElement('div');
            row.className = 'employer-job-row';
            
            const dateStr = new Date(job.created_at).toLocaleDateString(undefined, {
                year: 'numeric',
                month: 'short',
                day: 'numeric'
            });

            const statusText = job.is_filled ? 'Filled' : 'Active';
            const statusClass = job.is_filled ? 'status-badge status-rejected' : 'status-badge status-accepted';
            const fillToggleText = job.is_filled ? '<i class="fa-solid fa-lock-open"></i> Reopen' : '<i class="fa-solid fa-circle-check"></i> Fill';

            row.innerHTML = `
                <div class="employer-job-info">
                    <h4>${App.escapeHTML(job.title)}</h4>
                    <div class="employer-job-meta">
                        <span><i class="fa-solid fa-location-dot"></i> ${App.escapeHTML(job.location)}</span>
                        <span><i class="fa-solid fa-calendar"></i> Posted ${dateStr}</span>
                        <span><span class="${statusClass}">${statusText}</span></span>
                    </div>
                </div>
                <div class="employer-job-actions">
                    <button class="btn btn-accent btn-sm manage-applicants-btn">
                        <i class="fa-solid fa-users"></i> Applicants (${job.applicant_count})
                    </button>
                    <button class="btn btn-secondary btn-sm edit-job-btn"><i class="fa-solid fa-pen"></i> Edit</button>
                    <button class="btn btn-secondary btn-sm toggle-filled-btn">${fillToggleText}</button>
                    <button class="btn btn-danger btn-sm delete-job-btn"><i class="fa-solid fa-trash"></i></button>
                </div>
            `;

            // Event Listeners
            row.querySelector('.manage-applicants-btn').addEventListener('click', () => this.showApplicantsManager(job.id));
            row.querySelector('.edit-job-btn').addEventListener('click', () => this.openEditJobModal(job));
            row.querySelector('.toggle-filled-btn').addEventListener('click', () => this.toggleJobFilledState(job.id, job.is_filled));
            row.querySelector('.delete-job-btn').addEventListener('click', () => this.deleteJobListing(job.id));

            container.appendChild(row);
        });
    },

    // Toggle filled state
    async toggleJobFilledState(jobId, currentFilled) {
        const nextState = currentFilled ? 0 : 1;
        try {
            await App.apiFetch(`/api/jobs/${jobId}/fill`, {
                method: 'POST',
                body: JSON.stringify({ is_filled: nextState })
            });
            App.showToast(`Job updated successfully!`);
            this.loadListings();
            // If viewing applicants for this job, refresh it too
            if (this.activeJobIdForApplicants === jobId) {
                this.showApplicantsManager(jobId);
            }
        } catch (error) {
            App.showToast(error.message, 'error');
        }
    },

    // Delete job listing
    async deleteJobListing(jobId) {
        if (!confirm('Are you absolutely sure you want to delete this job listing? This will also delete all candidate applications associated with it.')) {
            return;
        }

        try {
            await App.apiFetch(`/api/jobs/${jobId}`, { method: 'DELETE' });
            App.showToast('Listing deleted successfully.');
            this.loadListings();
            
            // Close applicant manager if it was for this job
            if (this.activeJobIdForApplicants === jobId) {
                document.getElementById('employer-applicants-manager').style.display = 'none';
                this.activeJobIdForApplicants = null;
            }
        } catch (error) {
            App.showToast(error.message, 'error');
        }
    },

    // Show applicant manager drawer
    async showApplicantsManager(jobId) {
        this.activeJobIdForApplicants = jobId;
        const managerDiv = document.getElementById('employer-applicants-manager');
        const listContainer = document.getElementById('applicants-list-container');
        const titleSpan = document.getElementById('app-manager-job-title');

        managerDiv.style.display = 'block';
        listContainer.innerHTML = `
            <div style="text-align: center; padding: 2rem; color: var(--text-muted);">
                <i class="fa-solid fa-spinner fa-spin fa-2x" style="margin-bottom: 0.5rem; display: block;"></i> Loading candidate list...
            </div>
        `;
        
        // Scroll to the manager smoothly
        managerDiv.scrollIntoView({ behavior: 'smooth' });

        try {
            const data = await App.apiFetch(`/api/jobs/${jobId}/applicants`);
            titleSpan.textContent = data.job_title;
            this.renderApplicants(data.applicants);
        } catch (error) {
            App.showToast('Failed to load applicants.', 'error');
            managerDiv.style.display = 'none';
        }
    },

    // Render applicants list
    renderApplicants(applicants) {
        const listContainer = document.getElementById('applicants-list-container');
        listContainer.innerHTML = '';

        if (applicants.length === 0) {
            listContainer.innerHTML = `
                <div class="empty-state">
                    <i class="fa-solid fa-user-slash"></i>
                    <h3>No Candidates Applied</h3>
                    <p>No seekers have submitted applications for this opportunity yet.</p>
                </div>
            `;
            return;
        }

        applicants.forEach(applicant => {
            const card = document.createElement('div');
            card.className = 'applicant-card glass';

            const appliedDate = new Date(applicant.applied_at).toLocaleDateString(undefined, {
                year: 'numeric',
                month: 'short',
                day: 'numeric'
            });

            // Convert skills string to badges
            let skillsHTML = '';
            if (applicant.seeker_skills) {
                const skillsList = applicant.seeker_skills.split(',').map(s => s.trim()).filter(Boolean);
                skillsHTML = skillsList.map(skill => `<span class="skill-badge">${App.escapeHTML(skill)}</span>`).join('');
            } else {
                skillsHTML = '<span style="color: var(--text-muted); font-size: 0.8rem;">No skills listed</span>';
            }

            card.innerHTML = `
                <div class="applicant-avatar">
                    <img src="${applicant.seeker_avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=80&h=80'}" class="user-avatar" style="width: 50px; height: 50px; border-radius: var(--radius-full);" alt="Avatar">
                </div>
                <div class="applicant-info">
                    <h4 class="applicant-name">${App.escapeHTML(applicant.seeker_name)}</h4>
                    <p style="font-size: 0.9rem; color: var(--secondary); margin-bottom: 0.3rem;">
                        <i class="fa-solid fa-envelope"></i> ${App.escapeHTML(applicant.seeker_email)} 
                        ${applicant.seeker_phone ? ` | <i class="fa-solid fa-phone"></i> ${App.escapeHTML(applicant.seeker_phone)}` : ''}
                        ${applicant.seeker_website ? ` | <a href="${applicant.seeker_website}" target="_blank" style="text-decoration: underline;"><i class="fa-solid fa-globe"></i> Website</a>` : ''}
                    </p>
                    
                    <div style="margin-bottom: 0.5rem;">
                        <strong style="font-size: 0.85rem; color: var(--text-primary);">Skills: </strong>
                        <div class="applicant-skills" style="display: inline-flex; flex-wrap: wrap; gap: 0.3rem;">${skillsHTML}</div>
                    </div>
                    
                    ${applicant.seeker_experience ? `
                        <div style="margin-bottom: 0.8rem; font-size: 0.9rem;">
                            <strong style="color: var(--text-primary);">Experience:</strong>
                            <p style="color: var(--text-secondary); white-space: pre-wrap; font-size: 0.85rem; margin-top: 0.2rem;">${App.escapeHTML(applicant.seeker_experience)}</p>
                        </div>
                    ` : ''}

                    <div class="cover-letter-box">
                        <strong><i class="fa-solid fa-comment-dots"></i> Cover Letter / Pitch:</strong>
                        <p style="margin-top: 0.4rem; line-height: 1.5; color: var(--text-primary); font-size: 0.9rem;">${App.escapeHTML(applicant.cover_letter)}</p>
                    </div>
                </div>
                <div style="display: flex; flex-direction: column; align-items: flex-end; justify-content: space-between;">
                    <div style="font-size: 0.85rem; color: var(--text-muted);">Applied ${appliedDate}</div>
                    <div class="form-group" style="margin-bottom: 0; margin-top: 1rem; width: 150px;">
                        <label style="font-size: 0.75rem; text-transform: uppercase; margin-bottom: 0.2rem;">Status</label>
                        <select class="status-select" style="padding: 0.4rem; font-size: 0.85rem; background: rgba(30,41,59,0.8); border-radius: var(--radius-sm);">
                            <option value="pending" ${applicant.status === 'pending' ? 'selected' : ''}>Pending</option>
                            <option value="reviewing" ${applicant.status === 'reviewing' ? 'selected' : ''}>Reviewing</option>
                            <option value="interviewing" ${applicant.status === 'interviewing' ? 'selected' : ''}>Interviewing</option>
                            <option value="accepted" ${applicant.status === 'accepted' ? 'selected' : ''}>Accepted</option>
                            <option value="rejected" ${applicant.status === 'rejected' ? 'selected' : ''}>Rejected</option>
                        </select>
                    </div>
                </div>
            `;

            // Status dropdown change listener
            card.querySelector('.status-select').addEventListener('change', (e) => {
                this.updateApplicantStatus(applicant.application_id, e.target.value);
            });

            listContainer.appendChild(card);
        });
    },

    // Update status API
    async updateApplicantStatus(appId, newStatus) {
        try {
            await App.apiFetch(`/api/applications/${appId}/status`, {
                method: 'PUT',
                body: JSON.stringify({ status: newStatus })
            });
            App.showToast(`Candidate status updated to ${newStatus}.`);
        } catch (error) {
            App.showToast(error.message, 'error');
        }
    },

    // Open Modal to post a new job
    openPostJobModal() {
        const form = document.getElementById('job-form-element');
        form.reset();
        document.getElementById('job-form-id').value = '';
        document.getElementById('job-form-title').innerHTML = '<i class="fa-solid fa-file-pen"></i> Post an Opportunity';
        document.getElementById('job-form-submit-btn').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Post Listing';
        
        // Set default deadline to 30 days from now
        const deadlineInput = document.getElementById('job-deadline-input');
        const futureDate = new Date();
        futureDate.setDate(futureDate.getDate() + 30);
        deadlineInput.value = futureDate.toISOString().split('T')[0];

        App.openModal('jobForm');
    },

    // Open Modal to edit a job
    openEditJobModal(job) {
        document.getElementById('job-form-id').value = job.id;
        document.getElementById('job-form-title').innerHTML = '<i class="fa-solid fa-pen-to-square"></i> Edit Listing';
        document.getElementById('job-form-submit-btn').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Save Changes';

        document.getElementById('job-title-input').value = job.title;
        document.getElementById('job-type-input').value = job.job_type;
        document.getElementById('job-location-input').value = job.location;
        document.getElementById('job-salary-input').value = job.salary || '';
        document.getElementById('job-deadline-input').value = job.deadline || '';
        document.getElementById('job-desc-input').value = job.description;
        document.getElementById('job-reqs-input').value = job.requirements;

        App.openModal('jobForm');
    },

    // Handle job form submit (Both create and update)
    async handleJobSubmit(e) {
        e.preventDefault();
        const jobId = document.getElementById('job-form-id').value;
        const payload = {
            title: document.getElementById('job-title-input').value,
            job_type: document.getElementById('job-type-input').value,
            location: document.getElementById('job-location-input').value,
            salary: document.getElementById('job-salary-input').value,
            deadline: document.getElementById('job-deadline-input').value,
            description: document.getElementById('job-desc-input').value,
            requirements: document.getElementById('job-reqs-input').value
        };

        const isEdit = !!jobId;
        const url = isEdit ? `/api/jobs/${jobId}` : '/api/jobs';
        const method = isEdit ? 'PUT' : 'POST';

        try {
            await App.apiFetch(url, {
                method,
                body: JSON.stringify(payload)
            });
            App.showToast(`Opportunity ${isEdit ? 'updated' : 'posted'} successfully!`);
            App.closeModal('jobForm');
            this.loadListings();
            App.loadPublicJobs(); // Refresh public search results cache
        } catch (error) {
            App.showToast(error.message, 'error');
        }
    }
};

// Bind trigger buttons when document loaded
window.addEventListener('DOMContentLoaded', () => {
    document.getElementById('post-job-trigger-btn').addEventListener('click', () => Employer.openPostJobModal());
    document.getElementById('job-form-element').addEventListener('submit', (e) => Employer.handleJobSubmit(e));
    document.getElementById('close-applicants-manager-btn').addEventListener('click', () => {
        document.getElementById('employer-applicants-manager').style.display = 'none';
        Employer.activeJobIdForApplicants = null;
    });
});
