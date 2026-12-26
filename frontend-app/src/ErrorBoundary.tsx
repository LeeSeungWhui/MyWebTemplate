import { Component, type ReactNode } from 'react';
import { View } from 'react-native';
import { Button, Copy, Notice, Panel, styles } from './ui.tsx';

// Only rendering errors arrive here. Their text and stack are neither shown nor sent anywhere.
export class ErrorBoundary extends Component<{ children: ReactNode; retry: () => void }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={styles.center}>
        <Panel>
          <Copy kind="heading">문제가 발생했습니다</Copy>
          <Notice error>화면을 표시하는 중 문제가 발생했습니다. 다시 시도해 주세요.</Notice>
          <Button
            primary
            label="다시 시도"
            onPress={() => {
              this.props.retry();
              this.setState({ failed: false });
            }}
          />
        </Panel>
      </View>
    );
  }
}
