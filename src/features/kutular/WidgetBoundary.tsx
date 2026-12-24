import { Component, type ReactNode } from 'react';

interface Props {
  resetKey: unknown;
  children: ReactNode;
}

export class WidgetBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidUpdate(previous: Props) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="kutu-durum">
        <p>Bu kutu gösterilemedi.</p>
        <button type="button" className="button" onClick={() => this.setState({ failed: false })}>
          Yeniden dene
        </button>
      </div>
    );
  }
}
