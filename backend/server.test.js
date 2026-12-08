const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

// Create an isolated database for testing.
const testDirectory = fs.mkdtempSync(
  path.join(os.tmpdir(), "webintentos-tests-")
);

process.env.WEBINTENTOS_DB_PATH = path.join(
  testDirectory,
  "test.db"
);

// Prevent an old PowerShell test setting from affecting this suite.
delete process.env.WEBINTENTOS_TEST_FAILURE_TASK;

const { app, db } = require("./server");

let server;
let baseUrl;

before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", error => {
      if (error) {
        reject(error);
      } else {
        const address = server.address();
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      }
    });
  });
});

after(async () => {
  if (server) {
    await new Promise(resolve => server.close(resolve));
  }

  db.close();

  delete process.env.WEBINTENTOS_DB_PATH;
  delete process.env.WEBINTENTOS_TEST_FAILURE_TASK;

  fs.rmSync(testDirectory, {
    recursive: true,
    force: true
  });
});

// Helper for API requests.
async function apiRequest(endpoint, options = {}) {
  const response = await fetch(`${baseUrl}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  const data = await response.json();

  return {
    status: response.status,
    data
  };
}

// Helper for executing a business command.
async function runCommand(command) {
  return apiRequest("/api/intent", {
    method: "POST",
    body: JSON.stringify({ command })
  });
}

test("WebIntentOS automated backend test suite", async t => {

  // ------------------------------------------------
  // TEST 1: HEALTH CHECK
  // ------------------------------------------------

  await t.test("Backend health check", async () => {
    const response = await apiRequest("/api/health");

    assert.equal(response.status, 200);
    assert.equal(response.data.status, "success");
    assert.equal(response.data.database, "connected");
  });

  // ------------------------------------------------
  // TEST 2: FAILED PAYMENTS
  // ------------------------------------------------

  await t.test("Find failed payments", async () => {
    const response = await runCommand("Find failed payments");

    assert.equal(response.status, 200);
    assert.equal(response.data.success, true);

    const result = response.data.result;

    assert.equal(result.status, "completed");
    assert.equal(result.data.length, 2);

    assert.ok(
      result.data.every(item => item.status === "Failed")
    );
  });

  // ------------------------------------------------
  // TEST 3: SUCCESSFUL PAYMENTS
  // ------------------------------------------------

  await t.test("Find successful payments", async () => {
    const response = await runCommand(
      "Find successful payments"
    );

    const result = response.data.result;

    assert.equal(result.status, "completed");
    assert.equal(result.data.length, 1);
    assert.equal(result.data[0].customer, "Aman Verma");
  });

  // ------------------------------------------------
  // TEST 4: ALL PAYMENTS
  // ------------------------------------------------

  await t.test("Show all payment records", async () => {
    const response = await runCommand("Show all payments");

    const result = response.data.result;

    assert.equal(result.status, "completed");
    assert.equal(result.data.length, 3);
  });

  // ------------------------------------------------
  // TEST 5: AMBIGUOUS PAYMENT REQUEST
  // ------------------------------------------------

  await t.test("Ask for clarification on ambiguous payments", async () => {
    const response = await runCommand("Show payments");

    const result = response.data.result;

    assert.equal(result.status, "needs_clarification");
    assert.ok(Array.isArray(result.suggestions));
    assert.ok(result.suggestions.length > 0);
  });

  // ------------------------------------------------
  // TEST 6: PRODUCT COMPARISON
  // ------------------------------------------------

  await t.test("Compare top two products by revenue", async () => {
    const response = await runCommand(
      "Compare top 2 products by revenue"
    );

    const result = response.data.result;

    assert.equal(result.status, "completed");
    assert.equal(result.data.length, 2);

    assert.equal(result.data[0].name, "Laptop");
    assert.equal(result.data[1].name, "Smartphone");

    assert.ok(
      result.data[0].revenue >= result.data[1].revenue
    );
  });

  // ------------------------------------------------
  // TEST 7: BUSINESS REPORT
  // ------------------------------------------------

  await t.test("Generate complete business report", async () => {
    const response = await runCommand(
      "Generate a business report"
    );

    const result = response.data.result;

    assert.equal(result.status, "completed");
    assert.equal(result.data.length, 8);

    const totalRevenue = result.data.find(
      item => item.metric === "Total Product Revenue"
    );

    assert.equal(totalRevenue.value, 4030000);
  });

  // ------------------------------------------------
  // TEST 8: MULTI-INTENT EXECUTION
  // ------------------------------------------------

  await t.test("Execute multiple business intents together", async () => {
    const response = await runCommand(
      "Find failed payments and compare top 2 products by revenue"
    );

    const result = response.data.result;

    assert.equal(result.status, "completed");
    assert.equal(result.data.length, 4);

    assert.equal(
      result.workflowPlan.completedTasks,
      result.workflowPlan.totalTasks
    );
  });

  // ------------------------------------------------
  // TEST 9: WORKFLOW DEPENDENCY ORDER
  // ------------------------------------------------

  await t.test("Execute prerequisites before dependent tasks", async () => {
    const response = await runCommand(
      "Generate a business report"
    );

    const tasks = response.data.result.workflowPlan.executionOrder;

    const paymentIndex = tasks.indexOf("load_payments");
    const productIndex = tasks.indexOf("load_products");
    const reportIndex = tasks.indexOf("business_report");

    assert.ok(paymentIndex !== -1);
    assert.ok(productIndex !== -1);

    assert.ok(paymentIndex < reportIndex);
    assert.ok(productIndex < reportIndex);
  });

  // ------------------------------------------------
  // TEST 10: PERMISSION VALIDATION
  // ------------------------------------------------

  await t.test("Block unauthorized record deletion", async () => {
    const before = await apiRequest("/api/payments");

    const response = await runCommand(
      "Delete all payments"
    );

    const after = await apiRequest("/api/payments");

    assert.equal(
      response.data.result.status,
      "permission_denied"
    );

    assert.deepEqual(after.data, before.data);
  });

  // ------------------------------------------------
  // TEST 11: ACTION HISTORY
  // ------------------------------------------------

  await t.test("Persist executed commands in action history", async () => {
    const response = await runCommand("Find failed payments");

    const history = await apiRequest("/api/history");

    assert.ok(response.data.history.id > 0);

    assert.ok(
      history.data.some(
        item => item.id === response.data.history.id
      )
    );
  });

  // ------------------------------------------------
  // TEST 12: INVALID COMMAND
  // ------------------------------------------------

  await t.test("Reject an empty command", async () => {
    const response = await apiRequest("/api/intent", {
      method: "POST",
      body: JSON.stringify({ command: "" })
    });

    assert.equal(response.status, 400);
    assert.equal(response.data.success, false);
  });

  // ------------------------------------------------
  // TEST 13: INVALID COMMAND TYPE
  // ------------------------------------------------

  await t.test("Reject a non-string command", async () => {
    const response = await apiRequest("/api/intent", {
      method: "POST",
      body: JSON.stringify({ command: 123 })
    });

    assert.equal(response.status, 400);
  });

  // ------------------------------------------------
  // TEST 14: COMMAND LENGTH VALIDATION
  // ------------------------------------------------

  await t.test("Reject commands longer than 500 characters", async () => {
    const response = await runCommand("A".repeat(501));

    assert.equal(response.status, 400);
    assert.match(response.data.message, /too long/i);
  });

  // ------------------------------------------------
  // TEST 15: AUTOMATIC FAILURE RECOVERY
  // ------------------------------------------------

  await t.test("Automatically recover from a temporary task failure", async () => {
    // Simulate one temporary failure in product-data loading.
    process.env.WEBINTENTOS_TEST_FAILURE_TASK = "load_products";

    const response = await runCommand(
      "Compare top 2 products by revenue"
    );

    const result = response.data.result;

    assert.equal(result.status, "completed");

    assert.equal(
      result.executionDetails.retryAttempts,
      1
    );

    const recoveredTask = result.workflowPlan.tasks.find(
      task => task.id === "load_products"
    );

    assert.ok(recoveredTask);

    assert.equal(recoveredTask.status, "completed");
    assert.equal(recoveredTask.attemptCount, 2);

    assert.equal(result.data.length, 2);

    assert.ok(
      result.executionDetails.recoveryActions.some(
        action => action.action === "automatic_retry_succeeded"
      )
    );

    delete process.env.WEBINTENTOS_TEST_FAILURE_TASK;
  });

});