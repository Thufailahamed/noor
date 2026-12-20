import type { ComponentType } from 'react';
import { connect } from './modules/connect';
import { home } from './modules/home';
import { future, memories } from './modules/journey';
import { deen } from './modules/deen';
import { ai, learn, notifications, rewards, store } from './modules/more';
import { widgets } from './modules/widgets';
import { play } from './modules/play';
import { settings } from './modules/settings';

export const components: Record<string, Record<string, ComponentType>> = {
  home, connect, play, deen, memories, future, widgets, learn, ai, rewards, notifications, store, settings,
};
