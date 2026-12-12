import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import React, { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OptionSheet } from '../option-sheet';
import { Sheet } from '../sheet';
import { hideToast, runWithUndo, showToast, ToastHost, toastTiming } from '../toast';

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const withSafeArea = (ui: React.ReactElement) => <SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>;

describe('Sheet', () => {
  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Pressable onPress={() => setOpen(true)}>
          <Text>Open</Text>
        </Pressable>
        <Sheet visible={open} onClose={() => setOpen(false)} title="Pick one">
          <Text>Sheet body</Text>
        </Sheet>
      </>
    );
  }

  it('mounts while visible and unmounts after closing from the backdrop', async () => {
    const view = await render(<Harness />);
    expect(view.queryByText('Sheet body')).toBeNull();
    await fireEvent.press(view.getByText('Open'));
    expect(view.getByText('Pick one')).toBeTruthy();
    expect(view.getByText('Sheet body')).toBeTruthy();
    await fireEvent.press(view.getByLabelText('Close'));
    await waitFor(() => expect(view.queryByText('Sheet body')).toBeNull());
  });

  it('opens again after being closed (no invisible sheet left behind)', async () => {
    const view = await render(<Harness />);
    for (let i = 0; i < 2; i++) {
      await fireEvent.press(view.getByText('Open'));
      expect(view.getByText('Sheet body')).toBeTruthy();
      await fireEvent.press(view.getByLabelText('Close'));
      await waitFor(() => expect(view.queryByText('Sheet body')).toBeNull());
    }
  });

  it('OptionSheet picks a value and closes', async () => {
    const onSelect = jest.fn();
    const onClose = jest.fn();
    const view = await render(
      <OptionSheet visible title="Radius" options={['5', '10']} value="5" onSelect={onSelect} onClose={onClose} />,
    );
    expect(view.getByRole('button', { name: '5', selected: true })).toBeTruthy();
    await fireEvent.press(view.getByText('10'));
    expect(onSelect).toHaveBeenCalledWith('10');
    expect(onClose).toHaveBeenCalled();
  });
});

describe('Toast', () => {
  const original = toastTiming.durationMs;
  afterEach(async () => {
    toastTiming.durationMs = original;
    await act(async () => hideToast());
  });

  it('shows a message and hides it after its time', async () => {
    toastTiming.durationMs = 50;
    const view = await render(withSafeArea(<ToastHost />));
    await act(async () => showToast('Saved'));
    expect(view.getByText('Saved')).toBeTruthy();
    await waitFor(() => expect(view.queryByText('Saved')).toBeNull());
  });

  it('runWithUndo commits once its time is up', async () => {
    toastTiming.durationMs = 50;
    const commit = jest.fn(async () => {});
    const view = await render(withSafeArea(<ToastHost />));
    await act(async () => runWithUndo({ message: 'Interest withdrawn', commit }));
    expect(view.getByText('Interest withdrawn')).toBeTruthy();
    expect(commit).not.toHaveBeenCalled();
    await waitFor(() => expect(commit).toHaveBeenCalledTimes(1));
  });

  it('Undo cancels the commit and restores', async () => {
    toastTiming.durationMs = 200;
    const commit = jest.fn(async () => {});
    const onUndo = jest.fn();
    const view = await render(withSafeArea(<ToastHost />));
    await act(async () => runWithUndo({ message: 'Request hidden', commit, onUndo }));
    await fireEvent.press(view.getByText('Undo'));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(view.queryByText('Request hidden')).toBeNull();
    await new Promise((r) => setTimeout(r, 300));
    expect(commit).not.toHaveBeenCalled();
  });

  it('a second undoable action commits the first straight away', async () => {
    toastTiming.durationMs = 50;
    const first = jest.fn(async () => {});
    const second = jest.fn(async () => {});
    await act(async () => runWithUndo({ message: 'One', commit: first }));
    await act(async () => runWithUndo({ message: 'Two', commit: second }));
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
    await waitFor(() => expect(second).toHaveBeenCalledTimes(1));
  });
});
