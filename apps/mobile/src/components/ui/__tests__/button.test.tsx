import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Button } from '../button';

const deferred = () => {
  let resolve!: (v?: unknown) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('Button', () => {
  it('calls onPress and shows its label', async () => {
    const onPress = jest.fn();
    const view = await render(<Button label="Save" onPress={onPress} />);
    await fireEvent.press(view.getByText('Save'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('blocks repeat presses while a returned promise is pending, then shows the check', async () => {
    const d = deferred();
    const onPress = jest.fn(() => d.promise);
    const view = await render(<Button label="Confirm" onPress={onPress} />);
    await fireEvent.press(view.getByRole('button'));
    await fireEvent.press(view.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(view.getByRole('button').props.accessibilityState).toMatchObject({ busy: true, disabled: true });

    await act(async () => d.resolve());
    expect(view.getByTestId('button-success')).toBeTruthy();
    // Back to the label once the check has been seen.
    await waitFor(() => expect(view.getByText('Confirm')).toBeTruthy(), { timeout: 2000 });
  });

  it('shows the spinner only when the work outlasts the delay', async () => {
    const d = deferred();
    const view = await render(<Button label="Send" onPress={() => d.promise} />);
    await fireEvent.press(view.getByRole('button'));
    // Still the label right away: fast work never flashes a spinner.
    expect(view.getByText('Send')).toBeTruthy();
    await waitFor(() => expect(view.queryByText('Send')).toBeNull());
    await act(async () => d.resolve());
  });

  it('a promise resolving false is a failure: no check, ready again', async () => {
    const view = await render(<Button label="Retry" onPress={async () => false} />);
    await fireEvent.press(view.getByRole('button'));
    await waitFor(() => expect(view.getByRole('button').props.accessibilityState).toMatchObject({ busy: false }));
    expect(view.queryByTestId('button-success')).toBeNull();
    expect(view.getByText('Retry')).toBeTruthy();
  });

  it('controlled loading disables it', async () => {
    const onPress = jest.fn();
    const view = await render(<Button label="Save" loading onPress={onPress} />);
    await fireEvent.press(view.getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
  });
});
