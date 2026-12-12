import { describe, expect, it } from '@jest/globals';
import { render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { DelayedSpinner, SkeletonList } from '../skeleton';

describe('SkeletonList', () => {
  it('shows nothing at first, then a few placeholder rows', async () => {
    const view = await render(<SkeletonList variant="card" count={3} />);
    expect(view.queryByTestId('skeleton-list')).toBeNull();
    await waitFor(() => expect(view.getByTestId('skeleton-list')).toBeTruthy());
    expect(view.getByTestId('skeleton-list').children).toHaveLength(3);
  });
});

describe('DelayedSpinner', () => {
  it('appears only after the delay', async () => {
    const view = await render(<DelayedSpinner />);
    expect(view.queryByLabelText('Loading')).toBeNull();
    await waitFor(() => expect(view.getByLabelText('Loading')).toBeTruthy());
  });
});
