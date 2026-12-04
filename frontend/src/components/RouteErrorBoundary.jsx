import { Component } from 'react'

export default class RouteErrorBoundary extends Component {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="notes-main" role="alert">
          <h1>This page could not be opened.</h1>
          <p>Please check your connection and try again.</p>
          <button className="text-button" type="button" onClick={() => window.location.reload()}>
            Reload page
          </button>
        </main>
      )
    }

    return this.props.children
  }
}
