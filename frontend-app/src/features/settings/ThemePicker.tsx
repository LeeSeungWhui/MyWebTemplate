import { View } from 'react-native';
import type { Mode } from '../../lib/themeMode.ts';
import { Choices, Notice, styles } from '../../lib/ui.tsx';

interface ThemePickerProps {
  mode: Mode;
  choose: (mode: Mode) => void;
  saving: boolean;
  error: string;
}
export function ThemePicker({ mode, choose, saving, error }: ThemePickerProps) {
  return (
    <View style={styles.stack}>
      <Choices
        options={{ auto: '자동', light: '라이트', dark: '다크' }}
        value={mode}
        choose={choose}
        disabled={saving}
      />
      <Notice error>{error}</Notice>
    </View>
  );
}
