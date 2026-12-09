import { useEffect, useState } from "react";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { fetchHealth, type HealthResponse } from "./api/client";
import { AdminShell } from "./pages/admin/AdminShell";
import { GuidedPreVotingPage } from "./pages/voting/GuidedPreVotingPage";

function HomePage({ health, error }: { health: HealthResponse | null; error: string | null }) {
  return (
    <main style={{ maxWidth: 840, margin: "2rem auto", padding: "0 1rem", fontFamily: "system-ui" }}>
      <h1>E-Voting System for Visually Impaired Voters</h1>
      <p>
        Backend status:{" "}
        <strong>
          {health ? `${health.status} (DB: ${health.database})` : error ? `Error: ${error}` : "Checking..."}
        </strong>
      </p>
      <nav style={{ display: "flex", gap: "1rem", marginTop: "1rem" }}>
        <Link to="/vote">Accessible Voting Booth</Link>
        <Link to="/admin">Admin Portal</Link>
      </nav>
    </main>
  );
}

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Backend unreachable");
      });
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage health={health} error={error} />} />
        <Route path="/vote" element={<GuidedPreVotingPage />} />
        <Route path="/admin" element={<AdminShell />} />
      </Routes>
    </BrowserRouter>
  );
}
