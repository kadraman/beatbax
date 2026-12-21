/**
 * TransportControls - Manages play/pause/stop state machine and keyboard shortcuts
 */

import type { EventBus } from '../utils/event-bus.js';
import type { PlaybackManager } from './playback-manager.js';
import { createLogger } from '@beatbax/engine/util/logger';

const log = createLogger('ui:transport-controls');

export type TransportState = 'stopped' | 'playing' | 'paused';

export interface TransportControlsConfig {
  playButton: HTMLButtonElement;
  pauseButton: HTMLButtonElement;
  stopButton: HTMLButtonElement;
  applyButton?: HTMLButtonElement;
  enableKeyboardShortcuts?: boolean;
  /**
   * When this returns true, default full-document play is skipped.
   * Used for Pattern Grid section focus (ephemeral slice playback).
   */
  tryPlayOverride?: () => boolean | Promise<boolean>;
  /**
   * Opt-in for a single state-reflecting Play/Pause button: `playButton` is
   * the visible toggle (user clicks toggle play/pause/resume; programmatic
   * clicks keep play-only semantics via isTrusted). `pauseButton` may be a
   * detached proxy element so programmatic pause (menu "playback:pause")
   * still works. updateButtonStates drives aria-label/disabled/data-transport-state.
   */
  mergedPlayPause?: boolean;
}

/**
 * Manages transport controls (play/pause/stop) and keyboard shortcuts
 */
export class TransportControls {
  private state: TransportState = 'stopped';
  private config: TransportControlsConfig;
  private keyboardHandler: ((e: KeyboardEvent) => void) | null = null;
  private hasErrors: boolean = false;

  constructor(
    config: TransportControlsConfig,
    private playbackManager: PlaybackManager,
    private eventBus: EventBus,
    private getSource: () => string
  ) {
    this.config = config;
    this.setupEventListeners();
    this.setupKeyboardShortcuts();
    this.updateButtonStates();
  }

  /**
   * Set up button click listeners
   */
  private setupEventListeners(): void {
    if (this.config.mergedPlayPause) {
      // Single visible toggle button. User clicks toggle play/pause/resume;
      // programmatic .click() (menu Play, F5, auto-play) keeps play-only
      // semantics — isTrusted is false for those, and they must not pause.
      const btn = this.config.playButton;
      btn.setAttribute('data-has-listener', 'true');
      btn.addEventListener('click', (e) => {
        // Real user input: isTrusted, or mouse clicks carry detail ≥ 1.
        // Programmatic .click() (menu Play, F5, auto-play) is neither.
        const isUser = e.isTrusted || e.detail > 0;
        if (!isUser) {
          void this.handlePlay();
          return;
        }
        if (this.state === 'stopped') void this.handlePlay();
        else void this.handlePause();
      });
      // A distinct pauseButton (detached proxy in the desktop strip) keeps
      // programmatic pause (native menu "playback:pause") working.
      if (this.config.pauseButton !== btn) {
        this.config.pauseButton.addEventListener('click', () => {
          void this.handlePause();
        });
      }
    } else {
      // Play button
      this.config.playButton.setAttribute('data-has-listener', 'true');
      this.config.playButton.addEventListener('click', () => {
        this.handlePlay();
      });

      // Pause button
      this.config.pauseButton.addEventListener('click', () => {
        this.handlePause();
      });
    }

    // Stop button
    this.config.stopButton.addEventListener('click', () => {
      this.handleStop();
    });

    // Apply button (if provided)
    if (this.config.applyButton) {
      this.config.applyButton.addEventListener('click', () => {
        this.handleApply();
      });
    }

    // Listen to playback events to update state
    this.eventBus.on('playback:started', () => {
      this.setState('playing');
    });

    this.eventBus.on('playback:stopped', () => {
      this.setState('stopped');
    });

    this.eventBus.on('playback:paused', () => {
      this.setState('paused');
    });

    this.eventBus.on('playback:resumed', () => {
      this.setState('playing');
    });

    this.eventBus.on('playback:error', () => {
      this.setState('stopped');
    });
  }

  /**
   * Set up keyboard shortcuts
   */
  private setupKeyboardShortcuts(): void {
    if (!this.config.enableKeyboardShortcuts) return;

    this.keyboardHandler = (e: KeyboardEvent) => {
      // F5 = play if stopped, pause/resume if playing
      if (e.code === 'F5' && !this.isTyping(e)) {
        e.preventDefault();
        if (this.state === 'stopped') {
          this.handlePlay();
        } else {
          this.handlePause();
        }
      }

      // F8 = stop
      if (e.code === 'F8') {
        e.preventDefault();
        this.handleStop();
      }

      // Ctrl+Enter = apply/play
      if ((e.ctrlKey || e.metaKey) && e.code === 'Enter') {
        e.preventDefault();
        this.handleApply();
      }
    };

    document.addEventListener('keydown', this.keyboardHandler);
  }

  /**
   * Check if user is typing in an input element
   */
  private isTyping(e: KeyboardEvent): boolean {
    const target = e.target as HTMLElement;
    const tagName = target.tagName.toLowerCase();
    return (
      tagName === 'input' ||
      tagName === 'textarea' ||
      target.isContentEditable
    );
  }

  /**
   * Handle play button click (only starts playback when stopped)
   */
  private async handlePlay(): Promise<void> {
    if (this.state !== 'stopped') {
      // Already playing or paused, do nothing
      return;
    }

    // Start playback
    // Disable play button to prevent double-clicks
    this.config.playButton.disabled = true;

    try {
      if (this.config.tryPlayOverride) {
        const handled = await this.config.tryPlayOverride();
        if (handled) return;
      }
      const source = this.getSource();
      await this.playbackManager.play(source);
    } catch (error) {
      log.error('Playback failed:', error);
      // Error is already emitted by PlaybackManager
    } finally {
      // Re-enable button
      this.config.playButton.disabled = false;
    }
  }

  /**
   * Handle pause button click (toggles between pause and resume)
   */
  private async handlePause(): Promise<void> {
    if (this.state === 'playing') {
      // Pause
      try {
        await this.playbackManager.pause();
      } catch (error) {
        log.error('Pause failed:', error);
      }
      return;
    }

    if (this.state === 'paused') {
      // Resume
      try {
        await this.playbackManager.resume();
      } catch (error) {
        log.error('Resume failed:', error);
      }
      return;
    }
  }

  /**
   * Handle stop button click
   */
  private handleStop(): void {
    if (this.state === 'stopped') {
      // Already stopped, do nothing
      return;
    }

    this.playbackManager.stop();
  }

  /**
   * Handle apply button click
   */
  private async handleApply(): Promise<void> {
    // Apply = stop current playback and start new one
    if (this.state !== 'stopped') {
      this.handleStop();
    }

    // Wait a bit for stop to complete
    await new Promise(resolve => setTimeout(resolve, 100));

    if (this.config.tryPlayOverride) {
      const handled = await this.config.tryPlayOverride();
      if (handled) return;
    }

    // Then play
    await this.handlePlay();
  }

  /**
   * Update transport state
   */
  private setState(newState: TransportState): void {
    this.state = newState;
    this.updateButtonStates();
  }

  /**
   * Update button enabled/disabled states
   */
  private updateButtonStates(): void {
    if (this.config.mergedPlayPause) {
      // Single state-reflecting Play/Pause button: expose the current action
      // through aria-label (Play when stopped, Pause while playing, Resume
      // while paused) and a data-transport-state attribute the host CSS uses
      // to swap the icon; textContent is left alone so icons survive.
      const btn = this.config.playButton;
      btn.dataset.transportState = this.state;
      switch (this.state) {
        case 'stopped':
          btn.disabled = this.hasErrors;
          btn.setAttribute('aria-label', 'Play');
          break;
        case 'playing':
          btn.disabled = false;
          btn.setAttribute('aria-label', 'Pause');
          break;
        case 'paused':
          btn.disabled = false;
          btn.setAttribute('aria-label', 'Resume');
          break;
      }
      this.config.stopButton.disabled = this.state === 'stopped';
      if (this.config.applyButton) {
        this.config.applyButton.disabled = this.state === 'stopped' ? this.hasErrors : false;
      }
      return;
    }
    switch (this.state) {
      case 'stopped':
        this.config.playButton.disabled = this.hasErrors;
        this.config.playButton.textContent = '▶ Play';
        this.config.pauseButton.disabled = true;
        this.config.pauseButton.textContent = '⏸ Pause';
        this.config.stopButton.disabled = true;
        if (this.config.applyButton) {
          this.config.applyButton.disabled = this.hasErrors;
        }
        break;

      case 'playing':
        this.config.playButton.disabled = true;
        this.config.pauseButton.disabled = false;
        this.config.pauseButton.textContent = '⏸ Pause';
        this.config.stopButton.disabled = false;
        if (this.config.applyButton) {
          this.config.applyButton.disabled = false;
        }
        break;

      case 'paused':
        this.config.playButton.disabled = true;
        this.config.pauseButton.disabled = false;
        this.config.pauseButton.textContent = '▶ Resume';
        this.config.stopButton.disabled = false;
        if (this.config.applyButton) {
          this.config.applyButton.disabled = false;
        }
        break;
    }
  }

  /**
   * Set whether there are errors (disables play button)
   */
  setHasErrors(hasErrors: boolean): void {
    this.hasErrors = hasErrors;
    this.updateButtonStates();
  }

  /**
   * Get current transport state
   */
  getState(): TransportState {
    return this.state;
  }

  /**
   * Clean up event listeners
   */
  dispose(): void {
    if (this.keyboardHandler) {
      document.removeEventListener('keydown', this.keyboardHandler);
      this.keyboardHandler = null;
    }
  }
}
