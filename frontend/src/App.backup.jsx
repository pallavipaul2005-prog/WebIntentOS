
import { useEffect, useState } from "react";
import "./App.css";

const API_URL = "http://localhost:5000";

function App() {
  const [command, setCommand] = useState("");
  const [lastCommand, setLastCommand] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const [history, setHistory] = useState([]);
  const [workflows, setWorkflows] = useState([]);
  const [products, setProducts] = useState([]);
  const [payments, setPayments] = useState([]);

  const [activePage, setActivePage] = useState("overview");
  const [error, setError] = useState("");

  const [expandedWorkflow, setExpandedWorkflow] = useState(null);
  const [workflowDetails, setWorkflowDetails] = useState(null);
  const [workflowLoading, setWorkflowLoading] = useState(false);

  const [clearingHistory, setClearingHistory] = useState(false);
  const [historyMessage, setHistoryMessage] = useState("");

  const examples = [
    "Find all failed payments",
    "Show successful payments",
    "Analyse product sales",
    "Generate business report",
    "Delete all payments"
  ];

  async function loadHistory() {
    try {
      const response = await fetch(`${API_URL}/api/history`);
      if (!response.ok) throw new Error("History unavailable.");

      const data = await response.json();
      setHistory(Array.isArray(data) ? data : []);
    } catch (err) {
      setError("Cannot connect to backend. Check whether the server is running.");
    }
  }

  async function loadWorkflows() {
    try {
      const response = await fetch(`${API_URL}/api/workflows`);
      if (!response.ok) throw new Error("Unable to load workflows.");

      const data = await response.json();
      setWorkflows(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Unable to load workflows.");
    }
  }

  async function loadBusinessData() {
    try {
      const [productResponse, paymentResponse] = await Promise.all([
        fetch(`${API_URL}/api/products`),
        fetch(`${API_URL}/api/payments`)
      ]);

      if (!productResponse.ok || !paymentResponse.ok) {
        throw new Error("Unable to load business data.");
      }

      const productData = await productResponse.json();
      const paymentData = await paymentResponse.json();

      setProducts(Array.isArray(productData) ? productData : []);
      setPayments(Array.isArray(paymentData) ? paymentData : []);
    } catch (err) {
      setError(err.message || "Unable to load business data.");
    }
  }

  useEffect(() => {
    loadHistory();
    loadWorkflows();
    loadBusinessData();
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!command.trim() || loading) return;

    const submittedCommand = command.trim();

    setLoading(true);
    setError("");
    setResult(null);
    setLastCommand(submittedCommand);

    try {
      const response = await fetch(`${API_URL}/api/intent`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: submittedCommand })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Request failed.");

      setResult(data.result);
      setCommand("");

      await Promise.all([
        loadHistory(),
        loadWorkflows(),
        loadBusinessData()
      ]);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  // CLEAR HISTORY WITH CONFIRMATION
  async function handleClearHistory() {
    const confirmed = window.confirm(
      "Are you sure you want to clear all saved command and workflow history? Products and payments will not be affected. This action cannot be undone."
    );

    if (!confirmed) return;

    setClearingHistory(true);
    setHistoryMessage("");
    setError("");

    try {
      const response = await fetch(`${API_URL}/api/history`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: "CLEAR_HISTORY" })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to clear history.");
      }

      setHistory([]);
      setWorkflows([]);
      setExpandedWorkflow(null);
      setWorkflowDetails(null);
      setResult(null);
      setLastCommand("");

      setHistoryMessage(
        `History cleared successfully. ${data.deletedCount} records deleted.`
      );

      await Promise.all([loadHistory(), loadWorkflows()]);
    } catch (err) {
      setError(err.message || "Unable to clear history.");
    } finally {
      setClearingHistory(false);
    }
  }

  async function toggleWorkflow(id) {
    if (expandedWorkflow === id) {
      setExpandedWorkflow(null);
      setWorkflowDetails(null);
      setWorkflowLoading(false);
      return;
    }

    setExpandedWorkflow(id);
    setWorkflowDetails(null);
    setWorkflowLoading(true);
    setError("");

    try {
      const response = await fetch(`${API_URL}/api/workflows/${id}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to retrieve workflow details.");
      }

      setWorkflowDetails(data);
    } catch (err) {
      setError(err.message || "Unable to load workflow details.");
    } finally {
      setWorkflowLoading(false);
    }
  }

  const completed = history.filter(
    item => item.status === "completed"
  ).length;

  const clarification = history.filter(
    item => item.status === "needs_clarification"
  ).length;

  const denied = history.filter(
    item => item.status === "permission_denied"
  ).length;

  const failedPayments = payments.filter(
    item => String(item.status).toLowerCase() === "failed"
  ).length;

  function formatStatus(status) {
    return String(status || "unknown").replaceAll("_", " ");
  }

  function formatValue(value) {
    if (value === null || value === undefined) return "—";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
  }

  function renderTable(data) {
    if (!Array.isArray(data) || data.length === 0) {
      return <p className="empty-message">No records available.</p>;
    }

    const columns = Object.keys(data[0]);

    return (
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {columns.map(key => (
                <th key={key}>{key.replaceAll("_", " ")}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((item, index) => (
              <tr key={item.id ?? index}>
                {columns.map(key => (
                  <td key={key}>{formatValue(item[key])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  function navigate(page) {
    setActivePage(page);
    setError("");
    setHistoryMessage("");
  }

  function renderTechnicalDetails(savedResult, record) {
    const execution = savedResult?.executionDetails || {};

    return (
      <details className="technical-details">
        <summary>View technical details</summary>

        <div className="technical-content">
          <div className="technical-grid">
            <div>
              <span>Audit record</span>
              <strong>#{record?.id ?? "—"}</strong>
            </div>
            <div>
              <span>Execution status</span>
              <strong>{formatStatus(record?.status || savedResult?.status)}</strong>
            </div>
            <div>
              <span>Steps executed</span>
              <strong>{execution.executedSteps ?? "—"}</strong>
            </div>
            <div>
              <span>Result count</span>
              <strong>{execution.resultCount ?? savedResult?.data?.length ?? 0}</strong>
            </div>
            <div>
              <span>Tasks detected</span>
              <strong>
                {Array.isArray(execution.tasksDetected)
                  ? execution.tasksDetected.join(", ") || "None"
                  : "—"}
              </strong>
            </div>
            <div>
              <span>Recovery</span>
              <strong>{execution.recovery || "Not specified"}</strong>
            </div>
          </div>

          {Array.isArray(savedResult?.workflow) &&
            savedResult.workflow.length > 0 && (
              <div className="technical-steps">
                <h4>Generated workflow</h4>
                <ol>
                  {savedResult.workflow.map((step, index) => (
                    <li key={index}>{step}</li>
                  ))}
                </ol>
              </div>
            )}

          {savedResult?.verified !== undefined && (
            <div className="verification-panel">
              <strong>State verification</strong>
              <span className={savedResult.verified ? "verified" : "not-verified"}>
                {savedResult.verificationMessage ||
                  (savedResult.verified ? "Verified" : "Verification failed")}
              </span>
            </div>
          )}

          <div className="technical-command">
            <span>Original command</span>
            <p>{record?.command || "—"}</p>
          </div>
        </div>
      </details>
    );
  }

  function renderResult() {
    if (!result) return null;

    const hasData = Array.isArray(result.data) && result.data.length > 0;

    return (
      <section className="result-section">
        <div className="result-header">
          <div>
            <span className="eyebrow">LATEST EXECUTION</span>
            <h2>{result.intent || "Command result"}</h2>
          </div>
          <span className={`result-status ${result.status}`}>
            {formatStatus(result.status)}
          </span>
        </div>

        <div className="result-command">
          <span>YOUR COMMAND</span>
          <p>{lastCommand}</p>
        </div>

        <p className="result-message">{result.message}</p>

        {result.status === "permission_denied" && (
          <div className="notice warning-notice">
            <strong>Action blocked</strong>
            <p>
              This operation is not permitted. Your business records
              have not been modified.
            </p>
          </div>
        )}

        {result.status === "needs_clarification" && (
          <div className="notice warning-notice">
            <strong>More information required</strong>
            <p>Please provide more information before this request can be executed.</p>
            {Array.isArray(result.clarification) &&
              result.clarification.length > 0 && (
                <ul className="clarification-list">
                  {result.clarification.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              )}
          </div>
        )}

        {hasData ? (
          <div className="data-panel">
            <div className="data-panel-heading">
              <div>
                <h3>Business results</h3>
                <span>Information returned by your request</span>
              </div>
              <span className="record-count">{result.data.length} records</span>
            </div>
            {renderTable(result.data)}
          </div>
        ) : result.status === "completed" ? (
          <div className="success-summary">
            <span className="success-check">✓</span>
            <div>
              <strong>Request completed successfully</strong>
              <p>The operation returned no tabular records.</p>
            </div>
          </div>
        ) : null}

        {result.workflow && result.workflow.length > 0 && (
          <details className="technical-details">
            <summary>View generated workflow and verification</summary>
            <div className="technical-content">
              <div className="technical-steps">
                <h4>Generated workflow</h4>
                <ol>
                  {result.workflow.map((step, index) => (
                    <li key={index}>{step}</li>
                  ))}
                </ol>
              </div>

              {result.verified !== undefined && (
                <div className="verification-panel">
                  <strong>State verification</strong>
                  <span className={result.verified ? "verified" : "not-verified"}>
                    {result.verificationMessage ||
                      (result.verified ? "Verified" : "Verification failed")}
                  </span>
                </div>
              )}

              {result.executionDetails && (
                <p className="technical-note">
                  Steps executed: {result.executionDetails.executedSteps ?? "—"}
                  {" · "}
                  Results: {result.executionDetails.resultCount ?? 0}
                </p>
              )}
            </div>
          </details>
        )}
      </section>
    );
  }

  function renderOverview() {
    return (
      <>
        <section className="welcome">
          <span className="eyebrow">YOUR INTENT-NATIVE WORKSPACE</span>
          <h1>
            What would you like to <span>accomplish?</span>
          </h1>
          <p>
            Describe your goal in simple language. WebIntentOS interprets
            your request and executes the appropriate business operation.
          </p>

          <form className="command-box" onSubmit={handleSubmit}>
            <span className="command-icon">✳</span>
            <input
              value={command}
              onChange={e => setCommand(e.target.value)}
              placeholder="e.g. Find all failed payments..."
              aria-label="Enter your business command"
            />
            <button type="submit" disabled={loading || !command.trim()}>
              {loading ? "Processing..." : "Run Command →"}
            </button>
          </form>

          <div className="examples">
            <span>TRY:</span>
            {examples.map(example => (
              <button
                key={example}
                type="button"
                onClick={() => setCommand(example)}
              >
                {example}
              </button>
            ))}
          </div>

          {error && <div className="error-message">{error}</div>}
        </section>

        <section className="stats-grid">
          <div className="stat-card">
            <span>Total Commands</span>
            <h2>{history.length}</h2>
            <small>All recorded requests</small>
          </div>
          <div className="stat-card">
            <span>Completed Workflows</span>
            <h2>{completed}</h2>
            <small>Successfully executed</small>
          </div>
          <div className="stat-card">
            <span>Permission Denied</span>
            <h2>{denied}</h2>
            <small>Restricted operations blocked</small>
          </div>
          <div className="stat-card">
            <span>Needs Clarification</span>
            <h2>{clarification}</h2>
            <small>Requests requiring more details</small>
          </div>
        </section>

        <section className="overview-data">
          <div className="section-heading">
            <div>
              <span className="eyebrow">BUSINESS SNAPSHOT</span>
              <h2>Workspace Summary</h2>
            </div>
          </div>

          <div className="snapshot-grid">
            <div className="snapshot-card">
              <span>Products available</span>
              <strong>{products.length}</strong>
            </div>
            <div className="snapshot-card">
              <span>Total payments</span>
              <strong>{payments.length}</strong>
            </div>
            <div className="snapshot-card">
              <span>Failed payments</span>
              <strong>{failedPayments}</strong>
            </div>
          </div>
        </section>

        {renderResult()}
      </>
    );
  }

  function renderHistoricalWorkflowDetails(item) {
    if (workflowLoading) {
      return (
        <div className="workflow-detail-panel">
          <p className="empty-message">Loading saved results...</p>
        </div>
      );
    }

    if (!workflowDetails) {
      return (
        <div className="workflow-detail-panel">
          <p className="empty-message">Workflow details could not be loaded.</p>
        </div>
      );
    }

    const savedResult = workflowDetails.result || {};
    const hasData =
      Array.isArray(savedResult.data) && savedResult.data.length > 0;

    return (
      <div className="workflow-detail-panel">
        <div className="saved-result-heading">
          <div>
            <span className="eyebrow">SAVED EXECUTION</span>
            <h3>Workflow results</h3>
          </div>
          <span className={`result-status ${workflowDetails.status || item.status}`}>
            {formatStatus(workflowDetails.status || item.status)}
          </span>
        </div>

        <p className="result-message">
          {savedResult.message || "No saved execution summary is available."}
        </p>

        {hasData ? (
          <div className="data-panel">
            <div className="data-panel-heading">
              <div>
                <h3>Business results</h3>
                <span>Saved output from this execution</span>
              </div>
              <span className="record-count">{savedResult.data.length} records</span>
            </div>
            {renderTable(savedResult.data)}
          </div>
        ) : (
          <div className="empty-message">
            No tabular business results were saved for this workflow.
          </div>
        )}

        {renderTechnicalDetails(savedResult, workflowDetails)}
      </div>
    );
  }

  function renderWorkflows() {
    return (
      <section className="content-panel workflows-page">
        <div className="page-intro">
          <span className="eyebrow">EXECUTION CENTER</span>
          <h2>Your Workflows</h2>
          <p>
            View completed commands and revisit their saved business results.
          </p>
        </div>

        <div className="workflow-summary">
          <div>
            <span>Successful executions</span>
            <strong>{workflows.length}</strong>
          </div>
          <div>
            <span>All submitted commands</span>
            <strong>{history.length}</strong>
          </div>
        </div>

        <div className="workflow-list-heading">
          <div>
            <h3>Execution history</h3>
            <p>Select a workflow to view its saved results.</p>
          </div>
          <button
            className="refresh-button"
            onClick={() => {
              loadWorkflows();
              loadHistory();
            }}
          >
            ↻ Refresh
          </button>
        </div>

        {workflows.length === 0 ? (
          <div className="empty-state">
            <span>◇</span>
            <h3>No completed workflows yet</h3>
            <p>
              Run a successful command from Overview. Its results will
              appear here automatically.
            </p>
            <button
              className="primary-button"
              onClick={() => navigate("overview")}
            >
              Go to Overview
            </button>
          </div>
        ) : (
          <div className="workflow-list">
            {workflows.map(item => (
              <article
                className={`workflow-card ${
                  expandedWorkflow === item.id ? "workflow-card-open" : ""
                }`}
                key={item.id}
              >
                <div className="workflow-card-main-row">
                  <div className="workflow-card-icon">✓</div>
                  <div className="workflow-card-main">
                    <h3>{item.intent || "Business command"}</h3>
                    <p>{item.command}</p>
                    <span className="workflow-date">{item.time}</span>
                  </div>
                  <div className="workflow-card-actions">
                    <span className="result-status completed">Completed</span>
                    <button
                      className="view-results-button"
                      onClick={() => toggleWorkflow(item.id)}
                    >
                      {expandedWorkflow === item.id ? "Close results ↑" : "View results →"}
                    </button>
                  </div>
                </div>
                {expandedWorkflow === item.id &&
                  renderHistoricalWorkflowDetails(item)}
              </article>
            ))}
          </div>
        )}

        {error && <div className="error-message">{error}</div>}
      </section>
    );
  }

  function renderActionHistory() {
    return (
      <section className="content-panel">
        <div className="page-intro">
          <span className="eyebrow">AUDIT & ACCOUNTABILITY</span>
          <h2>Action History</h2>
          <p>
            Review every submitted command, including completed, blocked
            and clarification-required requests.
          </p>
        </div>

        <div className="audit-summary">
          <div>
            <span>Total records</span>
            <strong>{history.length}</strong>
          </div>
          <div>
            <span>Completed</span>
            <strong>{completed}</strong>
          </div>
          <div>
            <span>Blocked</span>
            <strong>{denied}</strong>
          </div>
          <div>
            <span>Clarification</span>
            <strong>{clarification}</strong>
          </div>
        </div>

        <div className="audit-heading">
          <h3>Recorded actions</h3>
          <div className="audit-actions">
            <button
              className="refresh-button"
              onClick={loadHistory}
              disabled={clearingHistory}
            >
              ↻ Refresh
            </button>

            <button
              className="clear-history-button"
              onClick={handleClearHistory}
              disabled={clearingHistory || history.length === 0}
            >
              {clearingHistory ? "Clearing..." : "Clear History"}
            </button>
          </div>
        </div>

        {historyMessage && (
          <div className="history-success-message">
            ✓ {historyMessage}
          </div>
        )}

        {history.length === 0 ? (
          <div className="empty-state">
            <span>◷</span>
            <h3>No actions recorded</h3>
            <p>Submitted commands will be recorded here.</p>
          </div>
        ) : (
          <div className="table-wrap audit-table-wrap">
            <table className="audit-table">
              <thead>
                <tr>
                  <th>Record ID</th>
                  <th>Command</th>
                  <th>Intent</th>
                  <th>Date / Time</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {history.map(item => (
                  <tr key={item.id}>
                    <td>#{item.id}</td>
                    <td className="audit-command">{item.command}</td>
                    <td>{item.intent}</td>
                    <td>{item.time}</td>
                    <td>
                      <span className={`result-status ${item.status}`}>
                        {formatStatus(item.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {error && <div className="error-message">{error}</div>}
      </section>
    );
  }

  function renderPage() {
    switch (activePage) {
      case "workflows":
        return renderWorkflows();

      case "products":
        return (
          <section className="content-panel">
            <div className="page-intro">
              <span className="eyebrow">BUSINESS DATA</span>
              <h2>Product Records</h2>
              <p>Available product sales and revenue information.</p>
            </div>
            {renderTable(products)}
          </section>
        );

      case "payments":
        return (
          <section className="content-panel">
            <div className="page-intro">
              <span className="eyebrow">BUSINESS DATA</span>
              <h2>Payment Records</h2>
              <p>Available payment transaction information.</p>
            </div>
            {renderTable(payments)}
          </section>
        );

      case "history":
        return renderActionHistory();

      default:
        return renderOverview();
    }
  }

  const pageTitles = {
    overview: "Overview",
    workflows: "Workflows",
    products: "Products",
    payments: "Payments",
    history: "Action History"
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">W</div>
          <div>
            <h2>WebIntentOS</h2>
            <span>Intent-based workspace</span>
          </div>
        </div>

        <div className="nav-label">WORKSPACE</div>

        <button
          className={`nav-item ${activePage === "overview" ? "active" : ""}`}
          onClick={() => navigate("overview")}
        >
          <span className="nav-icon">⌂</span>
          Overview
        </button>

        <button
          className={`nav-item ${activePage === "workflows" ? "active" : ""}`}
          onClick={() => navigate("workflows")}
        >
          <span className="nav-icon">◇</span>
          Workflows
        </button>

        <div className="nav-label">BUSINESS DATA</div>

        <button
          className={`nav-item ${activePage === "products" ? "active" : ""}`}
          onClick={() => navigate("products")}
        >
          <span className="nav-icon">▤</span>
          Products
        </button>

        <button
          className={`nav-item ${activePage === "payments" ? "active" : ""}`}
          onClick={() => navigate("payments")}
        >
          <span className="nav-icon">◉</span>
          Payments
        </button>

        <button
          className={`nav-item ${activePage === "history" ? "active" : ""}`}
          onClick={() => navigate("history")}
        >
          <span className="nav-icon">◷</span>
          Action History
        </button>

        <div className="sidebar-bottom">
          <div className="status-dot"></div>
          <div>
            <strong>System Online</strong>
            <span>Backend workspace</span>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <span className="breadcrumb">
              Workspace / {pageTitles[activePage]}
            </span>
            <h3>Business Command Center</h3>
          </div>

          <div className="online-badge">
            <span className="status-dot"></span>
            System Online
          </div>
        </header>

        {renderPage()}

        <footer>
          WebIntentOS · Intent-driven business operations
        </footer>
      </main>
    </div>
  );
}

export default App;
