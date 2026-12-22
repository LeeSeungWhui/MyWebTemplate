import { fireEvent, render, screen } from '@testing-library/react-native';
import Catalog from '../src/Component';
import { UiOverlay } from '../src/common/store/SharedStore';

test('catalog renders all twenty sections, updates bindings and opens the shared alert', async () => {
  await render(
    <>
      <Catalog />
      <UiOverlay />
    </>,
  );
  const sections = screen.getAllByText(/^\d+\. /).map((node) => String(node.props.children).split('.')[0]);
  expect(sections).toEqual(Array.from({ length: 20 }, (_, i) => String(i + 1)));
  await fireEvent.press(screen.getByText('카운트 증가'));
  expect(await screen.findAllByText(/^\{\s*"count": 1,/)).toHaveLength(2);
  await fireEvent.press(screen.getByText('기본 알림'));
  expect(screen.getByText('처리되었습니다.')).toBeTruthy();
});
