import { Alert, Platform } from 'react-native';

const formatMessage = (title, message) => {
  if (!message) {
    return title;
  }

  return `${title}\n\n${message}`;
};

export const showAlert = (title, message, buttons) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.alert(formatMessage(title, message));

    const actionButton = buttons?.find((button) => button.style !== 'cancel');
    actionButton?.onPress?.();
    return;
  }

  Alert.alert(title, message, buttons);
};

export const showConfirm = (title, message, onConfirm, confirmText = 'OK') => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (window.confirm(formatMessage(title, message))) {
      onConfirm?.();
    }
    return;
  }

  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: confirmText, style: 'destructive', onPress: onConfirm },
  ]);
};
