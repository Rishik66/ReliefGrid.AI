import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../App';

describe('ReliefGrid End-to-End Emergency Workflow Integration', () => {
  it('simulates emergency, runs AI query in Offline Mode, and restores starter data cleanly', async () => {
    const user = userEvent.setup();
    render(<App />);

    // 1. Trigger Simulate Emergency
    const simBtn = screen.getByRole('button', { name: /simulate emergency/i });
    await user.click(simBtn);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /North Ridge Road \(East\) just closed/i,
    );

    // 2. Toggle Offline Mode Test
    const offlineToggle = screen.getByRole('switch', { name: /offline mode test/i });
    await user.click(offlineToggle);
    expect(
      screen.getByText(/Offline Mode — Local Cache & Rule Engine Active/i),
    ).toBeInTheDocument();

    // 3. Navigate to AI Assistant and submit query
    const nav = screen.getByRole('navigation');
    const aiNavBtn = within(nav).getByRole('button', { name: /ai assistant/i });
    await user.click(aiNavBtn);

    expect(
      screen.getByText(/Autonomous Swarm Online · 3 Agents: SENTINEL · ATLAS · ORION/i),
    ).toBeInTheDocument();

    const input = screen.getByLabelText(/ask the reliefgrid ai assistant/i);
    await user.type(input, 'Which truck can deliver to Cedar Point?');
    await user.click(screen.getByRole('button', { name: /^ask$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Answered via Local Offline Engine/i)).toBeInTheDocument();
    });

    // 4. Open Settings and Restore Starter Data
    await user.click(screen.getByRole('button', { name: /^settings$/i }));
    await user.click(screen.getByRole('button', { name: /restore starter data/i }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
