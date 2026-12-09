export function AdminShell() {
  return (
    <main style={{ maxWidth: 960, margin: "2rem auto", padding: "0 1rem", fontFamily: "system-ui" }}>
      <h1>E-Voting Admin Portal</h1>
      <p>
        Foundation ready for Sprint 2–7 modules: 3-Layer Login (Password → Email OTP → PIN),
        CSV Uploads &amp; Row-Error Explorer, Citizen/Voter Inspector, Election Lifecycle, and
        Live Tallies.
      </p>
      <ul>
        <li>Layer 1: Password authentication (Sprint 2)</li>
        <li>Layer 2: Email OTP via local Mailpit / SMTP (Sprint 2)</li>
        <li>Layer 3: Admin PIN verification (Sprint 2)</li>
      </ul>
    </main>
  );
}
