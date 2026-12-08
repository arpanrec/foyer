import React from "react";
import PageError from "components/page-error";

// Catches an error thrown while a page renders and shows PageError in its place. Retrying renders the page again.
export default class PageErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error: error ?? new Error("Unknown error") };
  }

  render() {
    const { error } = this.state;
    if (error) return <PageError error={error} retry={() => this.setState({ error: null })} />;

    const { children } = this.props;
    return children;
  }
}
