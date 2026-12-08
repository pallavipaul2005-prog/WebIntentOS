# WebIntentOS – Intent-Based Web Navigation

**WebIntentOS** is an intent-based web application that transforms natural-language user goals into structured, permission-validated and verifiable workflows.

Instead of manually navigating multiple pages, menus and filters, users can simply describe what they want to accomplish. WebIntentOS interprets the request, plans the required tasks, validates permissions, executes supported operations, verifies results and maintains an auditable execution history.

---

## 1. Problem Statement

Traditional web applications require users to understand the application's structure and manually perform multiple steps to complete a task.

For example, a user who wants to investigate failed payments may need to:

- Navigate to the payment section.
- Search for payment records.
- Apply status filters.
- Review the failed transactions.
- Collect and interpret the results.

This navigation-centric approach can be time-consuming and complicated.

**WebIntentOS addresses this problem by making web applications goal-oriented rather than navigation-oriented.**

## 2. Proposed Solution

WebIntentOS provides a centralized interface where users can express their objectives using natural-language commands.

The system processes each request through an execution pipeline:

1. **Intent Interpretation** – Identifies the user's requested objective.
2. **Workflow Planning** – Creates the required tasks and dependencies.
3. **Permission Validation** – Checks whether requested operations are permitted.
4. **Task Execution** – Executes supported backend operations.
5. **Result Verification** – Checks execution outcomes and data consistency.
6. **Failure Recovery** – Supports automatic retry for eligible transient failures and clarification when requests are ambiguous.
7. **Audit History** – Stores workflow execution records for future inspection.

## 3. Key Features

### Natural-Language Intent Processing
Users can enter commands instead of manually navigating application sections.

### Multi-Intent Workflow Execution
The system supports multiple business objectives, including payment investigation, product analysis and business reporting.

### Dependency-Aware Workflow Planning
Identifies prerequisite tasks and arranges them in the appropriate execution order.

### Permission Validation
Restricted operations are blocked before execution to prevent unauthorized data modifications.

### Workflow Verification
Checks execution outcomes and verifies that protected data remains unchanged after blocked operations.

### Smart Failure Recovery
Supports a controlled retry mechanism for eligible task failures and records recovery actions.

### Clarification Handling
Requests additional information when a command is ambiguous instead of making unsupported assumptions.

### Persistent Action History
Stores workflow execution information using SQLite, allowing users to inspect previous actions.

### Interactive Dashboard
Provides dedicated sections for:

- Overview
- Workflows
- Products
- Payments
- Action History

### Execution Monitoring
Displays workflow status, task dependencies, execution results and recovery information.

## 4. Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js |
| Frontend tooling | Vite |
| Backend | Node.js |
| Backend framework | Express.js |
| Database | SQLite |
| Database library | better-sqlite3 |
| API communication | REST APIs |
| Programming languages | JavaScript |
| Styling | CSS |
| Development environment | Visual Studio Code |

## 5. System Architecture

WebIntentOS follows a modular frontend-backend architecture.

```text
             USER
               |
               v
      Natural Language Command
               |
               v
       REACT FRONTEND
       (Vite Dashboard)
               |
               v
        EXPRESS REST API
               |
               v
       INTENT PROCESSING
               |
               v
       WORKFLOW PLANNER
               |
               v
      PERMISSION VALIDATION
               |
               v
        TASK EXECUTION
               |
          +----+----+
          |         |
          v         v
      VERIFICATION  RECOVERY
          |         |
          +----+----+
               |
               v
        SQLITE DATABASE
         (Audit History)
               |
               v
       RESULTS TO FRONTEND
```

## 6. Application Screenshots

### Dashboard

![WebIntentOS Dashboard](screenshots/01-dashboard.png)

### Workflow Execution

![WebIntentOS Workflow Execution](screenshots/02-workflow-execution.png)

### Business Results

![WebIntentOS Business Results](screenshots/03-business-results.png)

### Permission Validation

![WebIntentOS Permission Validation](screenshots/04-permission-validation.png)

## 7. Example Commands

The following commands demonstrate the main capabilities of WebIntentOS.

| User Command | Expected Behaviour |
|---|---|
| Find failed payments | Retrieves failed payment records |
| Show successful payments | Retrieves successful payment records |
| Show payments | Requests clarification about payment status |
| Compare top 2 products by revenue | Analyses and ranks products |
| Generate business report | Generates a report using available business data |
| Delete all payments | Blocks the restricted operation |

## 8. Backend API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/` | Backend information |
| GET | `/api/health` | Health check |
| GET | `/api/capabilities` | Available capabilities |
| GET | `/api/permissions` | Permission information |
| GET | `/api/products` | Product records |
| GET | `/api/payments` | Payment records |
| POST | `/api/intent` | Process user intent |
| GET | `/api/history` | Retrieve action history |
| GET | `/api/history/:id` | Retrieve a history record |
| DELETE | `/api/history` | Clear history with confirmation |
| GET | `/api/workflows` | Retrieve completed workflows |
| GET | `/api/workflows/:id` | Retrieve workflow details |

## 9. Project Structure

```text
WebIntentOS/
|
|-- backend/
|   |-- server.js
|   |-- server.test.js
|   |-- package.json
|   |-- package-lock.json
|   |
|-- frontend/
|   |-- src/
|   |   |-- App.jsx
|   |   |-- App.css
|   |   |-- WorkflowDependencyGraph.jsx
|   |   |-- RecoveryMonitoringPanel.jsx
|   |
|   |-- package.json
|   |-- package-lock.json
|
|-- screenshots/
|   |-- 01-dashboard.png
|   |-- 02-workflow-execution.png
|   |-- 03-business-results.png
|   |-- 04-permission-validation.png
|
|-- .gitignore
|-- README.md
```

## 10. Installation and Setup

### Prerequisites

- Node.js and npm
- Visual Studio Code
- Git

### Step 1: Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

```bash
cd WebIntentOS
```

### Step 2: Install Backend Dependencies

```bash
cd backend
npm install
```

### Step 3: Start the Backend

```bash
npm start
```

The backend runs at:

```text
http://localhost:5000
```

### Step 4: Install Frontend Dependencies

Open a second terminal:

```bash
cd frontend
npm install
```

### Step 5: Start the Frontend

```bash
npm run dev
```

Open the Vite URL displayed in the terminal, usually:

```text
http://localhost:5173
```

## 11. Running Backend Tests

Navigate to the backend directory:

```bash
cd backend
```

Run:

```bash
npm test
```

The automated test suite covers:

- API health checks
- Payment queries
- Product comparison
- Business reporting
- Multi-intent processing
- Workflow dependency ordering
- Permission validation
- Data consistency
- Action history
- Input validation
- Failure recovery

## 12. Security and Permission Handling

WebIntentOS includes permission validation to prevent restricted operations from executing.

Examples of protected operations include deleting, modifying, transferring and refunding records.

The prototype demonstrates read-only business workflows and blocks restricted write-style requests.

Blocked operations are recorded, and protected data is checked for unexpected changes.

## 13. Current Scope and Limitations

WebIntentOS is a working prototype that uses seeded demonstration payment and product data.

- The intent-processing engine is rule-based.
- Payment and product information is demonstration data, not live third-party business data.
- External payment gateways and production business systems are not connected.
- The current permission model is designed for prototype demonstration and requires stronger authentication and authorization before production use.

## 14. Future Enhancements

- Integration with external business APIs.
- More advanced natural-language intent understanding.
- Configurable human approval workflows.
- Expanded workflow templates.
- Stronger authentication and role-based access control.
- Advanced analytics and reporting.
- Improved monitoring and execution observability.

## 15. Project Objective

WebIntentOS demonstrates how web applications can evolve from traditional navigation-based interfaces into intent-driven systems.

By combining intent interpretation, workflow planning, permission validation, execution, verification, recovery and audit history, the project provides a foundation for more efficient and transparent web interactions.

---

**WebIntentOS – Describe the goal. Inspect the plan. Trust the verified outcome.**

**Developed for:** SNH'26 Hackathon