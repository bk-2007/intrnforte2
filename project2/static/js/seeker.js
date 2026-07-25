// NovaCareer - Job Seeker Workspace Controller

const Seeker = {
    // Fetch Seeker's applications
    async loadApplications() {
        const listContainer = document.getElementById('seeker-apps-list');
        listContainer.innerHTML = `
            <tr>
                <td colspan="5" style="text-align: center; color: var(--text-muted);">
                    <i class="fa-solid fa-spinner fa-spin" style="margin-right: 0.5rem;"></i> Loading your applications...
                </td>
            </tr>
        `;

        try {
            const apps = await App.apiFetch('/api/applications/seeker');
            this.renderApplications(apps);
        } catch (error) {
            App.showToast('Failed to load application history.', 'error');
            listContainer.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align: center; color: var(--danger);">
                        Failed to load data. Please refresh.
                    </td>
                </tr>
            `;
        }
    },

    // Render applications into the dashboard table
    renderApplications(apps) {
        const listContainer = document.getElementById('seeker-apps-list');
        listContainer.innerHTML = '';

        if (apps.length === 0) {
            listContainer.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align: center; padding: 2rem; color: var(--text-muted);">
                        <i class="fa-solid fa-file-invoice" style="font-size: 2rem; margin-bottom: 0.5rem; display: block;"></i>
                        You haven't applied to any jobs yet.
                    </td>
                </tr>
            `;
            return;
        }

        apps.forEach(app => {
            const tr = document.createElement('tr');
            
            const appliedDate = new Date(app.applied_at).toLocaleDateString(undefined, {
                year: 'numeric',
                month: 'short',
                day: 'numeric'
            });

            // Construct status badge styling
            const statusClass = `status-${app.status}`;
            
            tr.innerHTML = `
                <td style="font-weight: 700; color: var(--text-primary); cursor: pointer;" class="app-title-link">
                    ${App.escapeHTML(app.title)}
                </td>
                <td>${App.escapeHTML(app.company_name)}</td>
                <td>${appliedDate}</td>
                <td><span class="status-badge ${statusClass}">${app.status}</span></td>
                <td>
                    <button class="btn btn-secondary btn-sm view-app-details"><i class="fa-solid fa-eye"></i> View Job</button>
                </td>
            `;

            // Click events
            const viewJobAction = () => {
                // Reconstruct job object structure to pass to App.openJobDetails
                App.openJobDetails({
                    id: app.job_id,
                    title: app.title,
                    company_name: app.company_name,
                    location: app.location,
                    job_type: app.job_type,
                    salary: app.salary,
                    description: '', // Desc and reqs loaded in-modal might be empty, but seeker dashboard knows seeker status
                    requirements: 'Applied to this job. Cover Letter submitted:\n\n' + app.cover_letter,
                    deadline: null,
                    is_filled: 0
                });
            };

            tr.querySelector('.app-title-link').addEventListener('click', viewJobAction);
            tr.querySelector('.view-app-details').addEventListener('click', viewJobAction);

            listContainer.appendChild(tr);
        });
    }
};
