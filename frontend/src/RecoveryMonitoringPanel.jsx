
function RecoveryMonitoringPanel({ executionDetails, workflowPlan }) {
  const execution = executionDetails || {};
  const tasks = Array.isArray(workflowPlan?.tasks)
    ? workflowPlan.tasks
    : [];

  const recoveryActions = Array.isArray(execution.recoveryActions)
    ? execution.recoveryActions
    : [];

  const retryAttempts = Number(execution.retryAttempts || 0);

  const failedTasks = tasks.filter(
    task => task.status === "failed"
  );

  const skippedTasks = tasks.filter(
    task => task.status === "skipped"
  );

  const recoveredTasks = tasks.filter(
    task =>
      task.status === "completed" &&
      Number(task.attemptCount || 0) > 1
  );

  const hasRecoveryInformation =
    retryAttempts > 0 ||
    recoveryActions.length > 0 ||
    failedTasks.length > 0 ||
    skippedTasks.length > 0 ||
    recoveredTasks.length > 0;

  if (!hasRecoveryInformation) {
    return (
      <section className="recovery-monitor-panel">
        <div className="recovery-monitor-heading">
          <div>
            <span className="eyebrow">FAILURE MANAGEMENT</span>
            <h3>Recovery Monitoring</h3>
          </div>
          <span className="recovery-indicator healthy">
            No failures
          </span>
        </div>

        <p className="recovery-empty">
          All workflow tasks completed without requiring recovery.
        </p>
      </section>
    );
  }

  return (
    <section className="recovery-monitor-panel">
      <div className="recovery-monitor-heading">
        <div>
          <span className="eyebrow">FAILURE MANAGEMENT</span>
          <h3>Recovery Monitoring</h3>
          <p>
            Task failures, retry attempts and recovery actions.
          </p>
        </div>

        <span className={`recovery-indicator ${
          failedTasks.length > 0 || skippedTasks.length > 0
            ? "attention"
            : "healthy"
        }`}>
          {failedTasks.length > 0 || skippedTasks.length > 0
            ? "Review required"
            : "Recovered"}
        </span>
      </div>

      <div className="recovery-stats-grid">
        <div className="recovery-stat">
          <span>Retry attempts</span>
          <strong>{retryAttempts}</strong>
        </div>

        <div className="recovery-stat">
          <span>Recovered tasks</span>
          <strong>{recoveredTasks.length}</strong>
        </div>

        <div className="recovery-stat">
          <span>Failed tasks</span>
          <strong>{failedTasks.length}</strong>
        </div>

        <div className="recovery-stat">
          <span>Skipped tasks</span>
          <strong>{skippedTasks.length}</strong>
        </div>
      </div>

      {recoveredTasks.length > 0 && (
        <div className="recovery-section">
          <h4>Successfully recovered</h4>

          {recoveredTasks.map(task => (
            <article className="recovery-task-card recovered" key={task.id}>
              <div className="recovery-task-title">
                <strong>{task.label}</strong>
                <span>Recovered</span>
              </div>

              <p>
                Successfully completed on attempt{" "}
                {task.attemptCount}.
              </p>

              <small>
                {task.recoveryAction || "Automatic retry succeeded."}
              </small>
            </article>
          ))}
        </div>
      )}

      {failedTasks.length > 0 && (
        <div className="recovery-section">
          <h4>Failed tasks</h4>

          {failedTasks.map(task => (
            <article className="recovery-task-card failed" key={task.id}>
              <div className="recovery-task-title">
                <strong>{task.label}</strong>
                <span>Failed</span>
              </div>

              <p>{task.message}</p>

              {Array.isArray(task.errors) &&
                task.errors.map((error, index) => (
                  <div className="recovery-error" key={index}>
                    <strong>Attempt {error.attempt}</strong>
                    <p>{error.message}</p>
                  </div>
                ))}

              <small>
                {task.recoveryAction}
              </small>
            </article>
          ))}
        </div>
      )}

      {skippedTasks.length > 0 && (
        <div className="recovery-section">
          <h4>Skipped tasks</h4>

          {skippedTasks.map(task => (
            <article className="recovery-task-card skipped" key={task.id}>
              <div className="recovery-task-title">
                <strong>{task.label}</strong>
                <span>Skipped</span>
              </div>

              <p>{task.message}</p>
              <small>{task.recoveryAction}</small>
            </article>
          ))}
        </div>
      )}

      {recoveryActions.length > 0 && (
        <div className="recovery-section">
          <h4>Recovery action log</h4>

          <div className="recovery-action-list">
            {recoveryActions.map((action, index) => (
              <article className="recovery-action-item" key={index}>
                <div>
                  <strong>{action.task}</strong>
                  <span>{String(action.action || "").replaceAll("_", " ")}</span>
                </div>

                {action.attempts !== undefined && (
                  <small>
                    Attempts: {action.attempts}
                  </small>
                )}

                {action.reason && <p>{action.reason}</p>}

                {Array.isArray(action.errors) &&
                  action.errors.map((error, errorIndex) => (
                    <p className="recovery-action-error" key={errorIndex}>
                      Attempt {error.attempt}: {error.message}
                    </p>
                  ))}
              </article>
            ))}
          </div>
        </div>
      )}

      <div className="recovery-footer">
        <strong>Recovery summary</strong>
        <p>
          {execution.recovery ||
            "Review the task-level recovery information above."}
        </p>
      </div>
    </section>
  );
}

export default RecoveryMonitoringPanel;
