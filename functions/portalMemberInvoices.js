const { Pool } = require("pg");

let pool;

function getPool(databaseUrl) {
  if (!pool) {
    const sslRequired = /sslmode=require/i.test(databaseUrl) || /neon\.tech/i.test(databaseUrl);
    pool = new Pool({
      connectionString: databaseUrl,
      max: 3,
      idleTimeoutMillis: 30_000,
      ssl: sslRequired ? { rejectUnauthorized: false } : undefined,
    });
    pool.on("error", (error) => {
      console.error("[portal-member-invoices] postgres pool error", error);
    });
  }
  return pool;
}

async function listMemberInvoices({ databaseUrl, email: rawEmail }) {
  const email = String(rawEmail ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error("Enter a valid registration email.");
  }

  const client = await getPool(databaseUrl).connect();
  try {
    const result = await client.query(
      `SELECT
         receipt.id,
         receipt."receiptId" AS "invoiceNumber",
         receipt."dateTimeIssued" AS date,
         receipt."amountPaid" AS amount,
         receipt.status,
         receipt."voidedAt",
         receipt."registrationId",
         receipt."packageName",
         receipt."personName" AS "studentName",
         receipt."paymentMethod",
         receipt."userId"
       FROM "Receipt" AS receipt
       LEFT JOIN "PackageRegistration" AS registration
         ON registration.id = receipt."registrationId"
       WHERE
         LOWER(COALESCE(registration."customerEmail", '')) = $1
         OR receipt."userId" IN (
           SELECT id FROM "User" WHERE LOWER(email) = $1 AND "isActive" = TRUE
         )
       ORDER BY receipt."dateTimeIssued" DESC`,
      [email],
    );

    return result.rows.map((row) => ({
      id: String(row.id),
      invoiceNumber: String(row.invoiceNumber ?? ""),
      date: row.date instanceof Date ? row.date.toISOString() : row.date,
      amount: Number(row.amount ?? 0),
      currency: "JOD",
      status: String(row.status).toUpperCase() === "VOIDED" || row.voidedAt
        ? "Refunded"
        : "Paid",
      registrationId: row.registrationId ?? null,
      packageName: row.packageName ?? null,
      studentName: row.studentName ?? null,
      paymentMethod: row.paymentMethod ?? null,
    }));
  } finally {
    client.release();
  }
}

module.exports = { listMemberInvoices };
