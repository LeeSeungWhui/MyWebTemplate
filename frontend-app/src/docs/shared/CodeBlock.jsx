import { View, Text, TouchableOpacity } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Icon } from '../../lib';
import { useState } from 'react';

const CodeBlock = ({ code }) => {
    const [feedback, setFeedback] = useState('');
    const copyToClipboard = async () => {
        try {
            const copied = await Clipboard.setStringAsync(code);
            setFeedback(copied ? '복사했습니다.' : '클립보드 쓰기가 허용되지 않았습니다.');
        } catch {
            setFeedback('복사하지 못했습니다. 클립보드 권한을 확인하세요.');
        }
    };

    return (
        <TouchableOpacity
            onPress={copyToClipboard}
            accessibilityRole="button"
            accessibilityLabel="예제 코드 복사"
            className="mt-2"
        >
            <View className="bg-gray-100 rounded-md p-4 flex-row items-center justify-between">
                <Text className="font-mono text-xs text-gray-800 flex-1">
                    {code}
                </Text>
                <View className="ml-2">
                    <Icon icon="md:content-copy" size="sm" color="#6B7280" />
                </View>
            </View>
            {feedback ? <Text accessibilityLiveRegion="polite">{feedback}</Text> : null}
        </TouchableOpacity>
    );
};

export default CodeBlock;
