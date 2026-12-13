import { h, render, Component } from 'https://esm.sh/preact@10.19.3';
import { useState, useEffect, useMemo } from 'https://esm.sh/preact@10.19.3/hooks';
import htm from 'https://esm.sh/htm@3.1.1';

// Bind HTM to Preact's h function
const html = htm.bind(h);

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, c => HTML_ESCAPES[c]);
}

// Simple markdown renderer (basic support). Escapes the file's text first, so only the tags
// below can reach innerHTML.
function renderMarkdown(text) {
    if (!text) return '';
    return escapeHtml(text)
        .replace(/^### (.+)$/gm, '<h3>$1</h3>')
        .replace(/^## (.+)$/gm, '<h2>$1</h2>')
        .replace(/^# (.+)$/gm, '<h1>$1</h1>')
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/`(.+?)`/g, '<code>$1</code>')
        .replace(/\n/g, '<br>');
}

// Format timestamp
function formatTimestamp(ms) {
    if (!ms) return 'N/A';
    return new Date(ms).toLocaleString();
}

// Compute histogram bins from submissions
function computeBins(submissions, maxGrade, binSize) {
    const numBins = Math.ceil((maxGrade + 1) / binSize);
    const bins = [];
    for (let i = 0; i < numBins; i++) {
        const start = i * binSize;
        const end = Math.min(start + binSize - 1, maxGrade);
        bins.push({
            start,
            end,
            count: 0,
            label: binSize === 1 ? `${start}` : `${start}-${end}`
        });
    }
    for (const sub of submissions) {
        const idx = Math.floor(sub.grade / binSize);
        if (idx < numBins) bins[idx].count++;
    }
    return bins;
}

// Grade Distribution Chart Component
function GradeChart({ distributions, maxGrade, actualGrade }) {
    const width = 400;
    const height = 150;
    const padding = { top: 20, right: 20, bottom: 30, left: 40 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;

    const barWidth = chartWidth / (maxGrade + 1) - 2;

    // Find max probability for scaling
    const allProbs = [...distributions.optimistic, ...distributions.expected, ...distributions.pessimistic];
    const maxProb = Math.max(...allProbs, 0.1);

    const scaleY = (p) => chartHeight - (p / maxProb) * chartHeight;
    const scaleX = (i) => (i / (maxGrade + 1)) * chartWidth;

    return html`
        <div class="grade-chart">
            <svg width="${width}" height="${height}">
                <g transform="translate(${padding.left}, ${padding.top})">
                    <!-- Y axis -->
                    <line x1="0" y1="0" x2="0" y2="${chartHeight}" stroke="#ccc" />

                    <!-- X axis -->
                    <line x1="0" y1="${chartHeight}" x2="${chartWidth}" y2="${chartHeight}" stroke="#ccc" />

                    <!-- Distribution lines -->
                    <polyline
                        fill="none"
                        stroke="#4CAF50"
                        stroke-width="2"
                        points="${distributions.optimistic.map((p, i) => `${scaleX(i) + barWidth/2},${scaleY(p)}`).join(' ')}"
                    />
                    <polyline
                        fill="none"
                        stroke="#2196F3"
                        stroke-width="2"
                        points="${distributions.expected.map((p, i) => `${scaleX(i) + barWidth/2},${scaleY(p)}`).join(' ')}"
                    />
                    <polyline
                        fill="none"
                        stroke="#FF5722"
                        stroke-width="2"
                        points="${distributions.pessimistic.map((p, i) => `${scaleX(i) + barWidth/2},${scaleY(p)}`).join(' ')}"
                    />

                    <!-- Actual grade marker -->
                    <line
                        x1="${scaleX(actualGrade) + barWidth/2}"
                        y1="0"
                        x2="${scaleX(actualGrade) + barWidth/2}"
                        y2="${chartHeight}"
                        stroke="#000"
                        stroke-width="2"
                        stroke-dasharray="4"
                    />

                    <!-- X axis labels (every 5 grades or so) -->
                    ${Array.from({length: maxGrade + 1}, (_, i) => i).filter(i => i % Math.ceil((maxGrade + 1) / 10) === 0 || i === maxGrade).map(i => html`
                        <text x="${scaleX(i) + barWidth/2}" y="${chartHeight + 15}" text-anchor="middle" font-size="10">${i}</text>
                    `)}
                </g>
            </svg>
            <div class="chart-legend">
                <span class="legend-item"><span class="legend-color" style="background: #4CAF50"></span> Optimistic</span>
                <span class="legend-item"><span class="legend-color" style="background: #2196F3"></span> Expected</span>
                <span class="legend-item"><span class="legend-color" style="background: #FF5722"></span> Pessimistic</span>
                <span class="legend-item"><span class="legend-color" style="background: #000"></span> Actual: ${actualGrade}</span>
            </div>
        </div>
    `;
}

// Grade Histogram Component
function GradeHistogram({ submissions, maxGrade, binSize }) {
    const width = 400;
    const height = 180;
    const padding = { top: 20, right: 20, bottom: 40, left: 45 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;

    const bins = useMemo(
        () => computeBins(submissions, maxGrade, binSize),
        [submissions, maxGrade, binSize]
    );

    const maxCount = Math.max(...bins.map(b => b.count), 1);
    const barWidth = Math.max((chartWidth / bins.length) - 2, 1);
    const barGap = 1;

    const scaleY = (count) => chartHeight - (count / maxCount) * chartHeight;
    const scaleX = (index) => index * (chartWidth / bins.length) + barGap;

    // Determine which labels to show to avoid crowding
    const labelInterval = Math.ceil(bins.length / 10);

    return html`
        <div class="grade-histogram">
            <svg width="${width}" height="${height}">
                <g transform="translate(${padding.left}, ${padding.top})">
                    <!-- Y axis -->
                    <line x1="0" y1="0" x2="0" y2="${chartHeight}" stroke="#ccc" />
                    <!-- X axis -->
                    <line x1="0" y1="${chartHeight}" x2="${chartWidth}" y2="${chartHeight}" stroke="#ccc" />

                    <!-- Y axis label -->
                    <text x="-30" y="${chartHeight / 2}" text-anchor="middle"
                          transform="rotate(-90, -30, ${chartHeight / 2})" font-size="11" fill="#666">
                        Count
                    </text>

                    <!-- Y axis ticks -->
                    ${[0, 0.5, 1].map(pct => html`
                        <text x="-5" y="${scaleY(pct * maxCount) + 4}"
                              text-anchor="end" font-size="10" fill="#666">
                            ${Math.round(pct * maxCount)}
                        </text>
                    `)}

                    <!-- Bars -->
                    ${bins.map((bin, i) => html`
                        <rect
                            x="${scaleX(i)}"
                            y="${scaleY(bin.count)}"
                            width="${barWidth}"
                            height="${chartHeight - scaleY(bin.count)}"
                            fill="#2196F3"
                            class="histogram-bar"
                        >
                            <title>${bin.label}: ${bin.count} submission${bin.count !== 1 ? 's' : ''}</title>
                        </rect>
                    `)}

                    <!-- X axis labels -->
                    ${bins.filter((_, i) => i % labelInterval === 0 || i === bins.length - 1).map((bin, _, arr) => {
                        const actualIndex = bins.indexOf(bin);
                        return html`
                            <text x="${scaleX(actualIndex) + barWidth / 2}" y="${chartHeight + 15}"
                                  text-anchor="middle" font-size="10" fill="#666">
                                ${bin.label}
                            </text>
                        `;
                    })}

                    <!-- X axis label -->
                    <text x="${chartWidth / 2}" y="${chartHeight + 30}" text-anchor="middle" font-size="11" fill="#666">
                        Grade
                    </text>
                </g>
            </svg>
        </div>
    `;
}

// Histogram with interactive bin size control
function GradeHistogramWithControls({ submissions, maxGrade }) {
    const [binSize, setBinSize] = useState(1);
    const maxBinSize = Math.max(Math.min(Math.ceil(maxGrade / 2), 10), 1);

    return html`
        <div class="histogram-container">
            <h3>Grade Distribution</h3>
            <div class="bin-control">
                <label>Bin size: <strong>${binSize}</strong></label>
                <input
                    type="range"
                    min="1"
                    max="${maxBinSize}"
                    step="1"
                    value="${binSize}"
                    onInput=${(e) => setBinSize(parseInt(e.target.value, 10))}
                />
                <span class="bin-info">
                    ${binSize === 1 ? '(individual grades)' : `(${Math.ceil((maxGrade + 1) / binSize)} bins)`}
                </span>
            </div>
            <${GradeHistogram}
                submissions=${submissions}
                maxGrade=${maxGrade}
                binSize=${binSize}
            />
        </div>
    `;
}

// Submission List Component
function SubmissionList({ submissions, selectedId, onSelect }) {
    return html`
        <div class="submission-list">
            <h3>Submissions (${submissions.length})</h3>
            <ul>
                ${submissions.map(sub => html`
                    <li
                        class="${selectedId === sub.id ? 'selected' : ''}"
                        onClick=${() => onSelect(sub.id)}
                    >
                        <span class="sub-id">${sub.id}</span>
                        <span class="sub-grade">${sub.grade}</span>
                    </li>
                `)}
            </ul>
        </div>
    `;
}

// Submission Detail Component with lazy content loading
function SubmissionDetail({ submission, maxGrade, contentFormat }) {
    const [content, setContent] = useState(null);
    const [loadingContent, setLoadingContent] = useState(false);
    const [contentError, setContentError] = useState(null);

    // Load content when submission changes
    useEffect(() => {
        if (!submission) {
            setContent(null);
            return;
        }

        async function loadContent() {
            setLoadingContent(true);
            setContentError(null);
            try {
                const res = await fetch(`/api/submissions/${submission.id}/content`);
                if (!res.ok) {
                    throw new Error(`Failed to load content: ${res.status}`);
                }

                // Handle PDF as binary, others as JSON
                if (contentFormat === 'pdf') {
                    const blob = await res.blob();
                    setContent({
                        format: 'pdf',
                        url: URL.createObjectURL(blob),
                    });
                } else {
                    const data = await res.json();
                    setContent(data);
                }
            } catch (err) {
                console.error('Failed to load content:', err);
                setContentError(err.message);
            } finally {
                setLoadingContent(false);
            }
        }

        loadContent();

        // Cleanup blob URL on unmount
        return () => {
            if (content?.url) {
                URL.revokeObjectURL(content.url);
            }
        };
    }, [submission?.id, contentFormat]);

    if (!submission) {
        return html`<div class="submission-detail empty">Select a submission</div>`;
    }

    return html`
        <div class="submission-detail">
            <h2>Submission: ${submission.id}</h2>

            <div class="grade-section">
                <div class="grade-display">
                    <span class="grade-value">${submission.grade}</span>
                    <span class="grade-max">/ ${maxGrade}</span>
                </div>

                <${GradeChart}
                    distributions=${submission.distributions}
                    maxGrade=${maxGrade}
                    actualGrade=${submission.grade}
                />
            </div>

            ${submission.additional && Object.keys(submission.additional).length > 0 && html`
                <div class="additional-data">
                    <h3>Additional Data</h3>
                    <dl>
                        ${Object.entries(submission.additional).map(([key, value]) => html`
                            <dt>${key}</dt>
                            <dd>${typeof value === 'string'
                                ? html`<div class="content-markdown" dangerouslySetInnerHTML=${{ __html: renderMarkdown(value) }}></div>`
                                : (value ?? 'N/A')}</dd>
                        `)}
                    </dl>
                </div>
            `}

            <div class="content-section">
                <h3>Content</h3>
                ${loadingContent && html`
                    <div class="loading-content">
                        <div class="spinner"></div>
                        <p>Loading content...</p>
                    </div>
                `}
                ${contentError && html`
                    <div class="content-error">Error: ${contentError}</div>
                `}
                ${!loadingContent && !contentError && content?.format === 'markdown' && html`
                    <div class="content-markdown" dangerouslySetInnerHTML=${{ __html: renderMarkdown(content.content) }}></div>
                `}
                ${!loadingContent && !contentError && content?.format === 'pdf' && html`
                    <div class="content-pdf">
                        <object data="${content.url}" type="application/pdf" width="100%" height="600">
                            <p>PDF cannot be displayed. <a href="${content.url}" download>Download PDF</a></p>
                        </object>
                    </div>
                `}
                ${!loadingContent && !contentError && content?.format === 'images' && html`
                    <div class="content-images">
                        ${content.pages.map((base64, i) => html`
                            <img src="data:image/jpeg;base64,${base64}" alt="Page ${i + 1}" />
                        `)}
                    </div>
                `}
            </div>
        </div>
    `;
}

// Task Info Component
function TaskInfo({ manifest, task, rubric, prompt, submissions }) {
    const [showRubric, setShowRubric] = useState(false);
    const [showPrompt, setShowPrompt] = useState(false);

    return html`
        <div class="task-info">
            <h2>Task Information</h2>

            <dl class="task-details">
                <dt>Task ID</dt>
                <dd>${manifest.task_id}</dd>

                <dt>Version</dt>
                <dd>${task.version}</dd>

                <dt>EDF Version</dt>
                <dd>${manifest.edf_version}</dd>

                <dt>Created</dt>
                <dd>${formatTimestamp(manifest.created_at)}</dd>

                <dt>Max Grade</dt>
                <dd>${task.max_grade}</dd>

                <dt>Content Format</dt>
                <dd>${manifest.content_format}</dd>

                <dt>Submissions</dt>
                <dd>${manifest.submission_count}</dd>
            </dl>

            ${submissions && submissions.length > 0 && html`
                <${GradeHistogramWithControls}
                    submissions=${submissions}
                    maxGrade=${task.max_grade}
                />
            `}

            ${task.additional && Object.keys(task.additional).length > 0 && html`
                <div class="task-additional">
                    <h3>Additional Data</h3>
                    <dl>
                        ${Object.entries(task.additional).map(([key, value]) => html`
                            <dt>${key}</dt>
                            <dd>${typeof value === 'string'
                                ? html`<div class="content-markdown" dangerouslySetInnerHTML=${{ __html: renderMarkdown(value) }}></div>`
                                : (value ?? 'N/A')}</dd>
                        `)}
                    </dl>
                </div>
            `}

            ${rubric && html`
                <div class="collapsible">
                    <button onClick=${() => setShowRubric(!showRubric)}>
                        ${showRubric ? '▼' : '▶'} Rubric
                    </button>
                    ${showRubric && html`
                        <div class="collapsible-content" dangerouslySetInnerHTML=${{ __html: renderMarkdown(rubric) }}></div>
                    `}
                </div>
            `}

            ${prompt && html`
                <div class="collapsible">
                    <button onClick=${() => setShowPrompt(!showPrompt)}>
                        ${showPrompt ? '▼' : '▶'} Prompt
                    </button>
                    ${showPrompt && html`
                        <div class="collapsible-content" dangerouslySetInnerHTML=${{ __html: renderMarkdown(prompt) }}></div>
                    `}
                </div>
            `}
        </div>
    `;
}

// Loading Component
function Loading({ message }) {
    return html`
        <div class="loading">
            <div class="spinner"></div>
            <p>${message || 'Loading...'}</p>
        </div>
    `;
}

// Error Component
function ErrorDisplay({ error }) {
    return html`
        <div class="error">
            <h2>Error</h2>
            <p>${error}</p>
        </div>
    `;
}

// Main App Component
function App() {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [edfData, setEdfData] = useState(null);
    const [selectedSubmission, setSelectedSubmission] = useState(null);
    const [view, setView] = useState('task'); // 'task' or 'submissions'

    // Load EDF file on mount
    useEffect(() => {
        loadEdfFile();
    }, []);

    async function loadEdfFile() {
        try {
            setLoading(true);

            // Fetch manifest and task data from API
            const manifestRes = await fetch('/api/manifest');
            if (!manifestRes.ok) {
                throw new Error(`Failed to fetch manifest: ${manifestRes.status}`);
            }
            const { manifest, task, rubric, prompt } = await manifestRes.json();

            // Fetch submissions list (without content)
            const subsRes = await fetch('/api/submissions');
            if (!subsRes.ok) {
                throw new Error(`Failed to fetch submissions: ${subsRes.status}`);
            }
            const { submissions } = await subsRes.json();

            setEdfData({
                manifest,
                task,
                rubric,
                prompt,
                submissions,
            });

            if (submissions.length > 0) {
                setSelectedSubmission(submissions[0].id);
            }

            setLoading(false);
        } catch (err) {
            console.error('Failed to load EDF:', err);
            setError(err.message);
            setLoading(false);
        }
    }

    if (loading) {
        return html`<${Loading} message="Loading EDF file..." />`;
    }

    if (error) {
        return html`<${ErrorDisplay} error=${error} />`;
    }

    if (!edfData) {
        return html`<${ErrorDisplay} error="No data loaded" />`;
    }

    const currentSubmission = edfData.submissions.find(s => s.id === selectedSubmission);

    return html`
        <div class="app">
            <header>
                <h1>EDF Viewer</h1>
                <nav>
                    <button class="${view === 'task' ? 'active' : ''}" onClick=${() => setView('task')}>Task</button>
                    <button class="${view === 'submissions' ? 'active' : ''}" onClick=${() => setView('submissions')}>Submissions</button>
                </nav>
            </header>

            <main>
                ${view === 'task' && html`
                    <${TaskInfo}
                        manifest=${edfData.manifest}
                        task=${edfData.task}
                        rubric=${edfData.rubric}
                        prompt=${edfData.prompt}
                        submissions=${edfData.submissions}
                    />
                `}

                ${view === 'submissions' && html`
                    <div class="submissions-view">
                        <${SubmissionList}
                            submissions=${edfData.submissions}
                            selectedId=${selectedSubmission}
                            onSelect=${setSelectedSubmission}
                        />
                        <${SubmissionDetail}
                            submission=${currentSubmission}
                            maxGrade=${edfData.task.max_grade}
                            contentFormat=${edfData.manifest.content_format}
                        />
                    </div>
                `}
            </main>
        </div>
    `;
}

// Render the app
render(html`<${App} />`, document.getElementById('app'));
