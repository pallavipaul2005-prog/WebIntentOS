
function WorkflowDependencyGraph({ plan }) {
  const tasks = Array.isArray(plan?.tasks) ? plan.tasks : [];

  if (tasks.length === 0) return null;

  const completed = tasks.filter(
    task => task.status === "completed"
  ).length;

  function getStatusLabel(status) {
    const labels = {
      completed: "Completed",
      failed: "Failed",
      skipped: "Skipped",
      pending: "Pending"
    };

    return labels[status] || status || "Unknown";
  }

  function getDependencyNames(dependencies) {
    if (!Array.isArray(dependencies) || dependencies.length === 0) {
      return ["No prerequisites"];
    }

    return dependencies.map(id => {
      const dependency = tasks.find(task => task.id === id);
      return dependency?.label || id;
    });
  }

  return (
    <section className="dependency-graph-panel">
      <div className="dependency-graph-header">
        <div>
          <span className="eyebrow">WORKFLOW INTELLIGENCE</span>
          <h3>Execution Dependency Graph</h3>
          <p>
            Tasks are arranged according to their prerequisites.
          </p>
        </div>

        <div className="dependency-progress">
          <strong>{completed}/{tasks.length}</strong>
          <span>Tasks completed</span>
        </div>
      </div>

      <div className="dependency-task-list">
        {tasks.map((task, index) => (
          <div className="dependency-task-wrapper" key={task.id}>
            <article className={`dependency-task-card ${task.status || "pending"}`}>
              <div className="dependency-task-number">
                {index + 1}
              </div>

              <div className="dependency-task-content">
                <div className="dependency-task-title-row">
                  <div>
                    <span className="dependency-task-type">
                      {task.type === "prerequisite"
                        ? "DATA PREREQUISITE"
                        : "REQUESTED OPERATION"}
                    </span>

                    <h4>{task.label}</h4>
                  </div>

                  <span className={`dependency-status ${task.status || "pending"}`}>
                    {getStatusLabel(task.status)}
                  </span>
                </div>

                <div className="dependency-task-meta">
                  <span>
                    Dependencies:{" "}
                    {getDependencyNames(task.dependencies).join(", ")}
                  </span>

                  {task.resultCount !== undefined && (
                    <span>
                      Results: {task.resultCount}
                    </span>
                  )}
                </div>

                {task.message && (
                  <p className="dependency-task-message">
                    {task.message}
                  </p>
                )}
              </div>
            </article>

            {index !== tasks.length - 1 && (
              <div className="dependency-connector">
                <span>↓</span>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="dependency-graph-footer">
        <span>
          Execution order: {tasks.map(task => task.label).join(" → ")}
        </span>
      </div>
    </section>
  );
}

export default WorkflowDependencyGraph;
