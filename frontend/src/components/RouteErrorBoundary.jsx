import { Component } from 'react'
import { useLocation } from 'react-router-dom'

/** @typedef {{ children: import('react').ReactNode, locationKey: string }} RouteErrorBoundaryProps */
/** @typedef {{ hasError: boolean }} RouteErrorBoundaryState */

/** @extends {Component<RouteErrorBoundaryProps, RouteErrorBoundaryState>} */
class RouteErrorBoundaryInstance extends Component {
  /** @param {RouteErrorBoundaryProps} props */
  constructor(props) {
    super(props)
    /** @type {RouteErrorBoundaryState} */
    this.state = { hasError: false }
  }

  /** @returns {RouteErrorBoundaryState} */
  static getDerivedStateFromError() {
    return { hasError: true }
  }

  /** @param {RouteErrorBoundaryProps} previousProps */
  componentDidUpdate(previousProps) {
    if (this.props.locationKey !== previousProps.locationKey && this.state.hasError) {
      this.setState({ hasError: false })
    }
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

/** @param {{ children: import('react').ReactNode }} props */
export default function RouteErrorBoundary({ children }) {
  const location = useLocation()
  return <RouteErrorBoundaryInstance locationKey={location.key}>{children}</RouteErrorBoundaryInstance>
}
