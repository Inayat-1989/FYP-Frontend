import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: "",
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || "An unexpected interface error occurred.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("UI ErrorBoundary caught an error:", error, info);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <main
          role="alert"
          style={{ maxWidth: 720, margin: "3rem auto", padding: "1.5rem", fontFamily: "system-ui" }}
        >
          <h1>Something went wrong</h1>
          <p>{this.state.errorMessage}</p>
          <a href="/" style={{ display: "inline-block", marginTop: "1rem" }}>
            Return to Home
          </a>
        </main>
      );
    }
    return this.props.children;
  }
}
