import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { TextField } from '../text-field';

describe('TextField', () => {
  it('renders its label', async () => {
    const { getByText } = await render(<TextField label="Email address" value="" onChangeText={() => {}} />);
    expect(getByText('Email address')).toBeTruthy();
  });

  it('shows the error prop text', async () => {
    const { getByText } = await render(
      <TextField
        label="Email"
        value=""
        onChangeText={() => {}}
        error="Enter a valid email address"
      />,
    );
    expect(getByText('Enter a valid email address')).toBeTruthy();
  });

  it('calls onChangeText when the input changes', async () => {
    const onChangeText = jest.fn();
    const { getByPlaceholderText } = await render(
      <TextField
        label="Email"
        value=""
        onChangeText={onChangeText}
        placeholder="you@example.com"
      />,
    );
    fireEvent.changeText(getByPlaceholderText('you@example.com'), 'a@b.com');
    expect(onChangeText).toHaveBeenCalledWith('a@b.com');
  });
});
