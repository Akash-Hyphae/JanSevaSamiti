import { Component } from 'react';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected crash.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#111111] p-6 text-[#F5F5F0]">
          <div className="max-w-md border-2 border-[#FF4081] bg-[#1A1A1A] p-8 text-center brutal-shadow-lime">
            <h1 className="font-display text-4xl text-[#FF4081]">SYSTEM KAAND</h1>
            <p className="mt-3 font-marker text-lg text-[#CCFF00]">Something broke inside the HQ.</p>
            <p className="mt-2 text-xs text-[#F5F5F0]/70">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 border-2 border-black bg-[#CCFF00] px-6 py-2 font-bold text-[#111111] brutal-shadow"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
