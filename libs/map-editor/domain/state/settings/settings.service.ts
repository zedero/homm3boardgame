import { Injectable, Signal, signal } from '@angular/core';
import { Store } from '@ngrx/store';
import { domainSettingsEventActions } from './settings.actions';
import { selectSettingsState } from './settings.selectors';
import { storage } from '../../embed/embed-mode';

const version = 2;
const storageKey = 'scenarioCreatorSettings_v' + version;

@Injectable({
  providedIn: 'root',
})
export class SettingsService {
  saveSettings() {
    const settings = this.store.selectSignal(selectSettingsState);
    storage.setItem(storageKey, JSON.stringify(settings()));
  }
  loadSettings() {
    const data = storage.getItem(storageKey);
    if (data) {
      const settings = JSON.parse(data);
      this.store.dispatch(
        domainSettingsEventActions.loadSettingsSuccess({
          settings,
        })
      );
    }
  }

  constructor(private store: Store) {
    this.loadSettings();
  }
}
