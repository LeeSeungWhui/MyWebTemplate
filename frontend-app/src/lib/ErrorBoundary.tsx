/**
 * 파일명: src/lib/ErrorBoundary.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: SCR-29 렌더링 오류 복구 화면
 */

import { Component, type ReactNode } from 'react';
import { View } from 'react-native';
import { Button, Copy, Notice, Panel, styles } from './ui.tsx';

/** 오류 경계 계약 */
interface ErrorBoundaryProps {
  /** 감쌀 화면 */
  children: ReactNode;
  /** 화면을 다시 만들기 직전에 부르는 정리 */
  retry: () => void;
}

/** 렌더링 오류만 받는다. 예외의 문구와 스택은 보이지 않고 어디로도 보내지 않는다. */
class ErrorBoundary extends Component<ErrorBoundaryProps> {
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

export { ErrorBoundary };
