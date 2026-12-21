import '@styles/main.scss';

import { cWarn, onReady } from '@ts/humans/helper';
import Store from '@ts/slz/store';
import Schedule from '@ts/slz/schedule';
import Sheet from '@ts/slz/sheet';
import Who from '@ts/slz/who';
import NavFilter from '@ts/slz/nav-filter';
import Status from '@ts/slz/status';
import Toast from '@ts/slz/toast';
import Confetti from '@ts/slz/confetti';
import Stage from '@ts/slz/stage';

onReady(() => {
    // UI components subscribe to store events, so they initialize first
    Toast.getInstance();
    Sheet.getInstance();
    Schedule.getInstance();
    Who.getInstance();
    Status.getInstance();
    NavFilter.getInstance();
    Confetti.getInstance();
    Stage.getInstance();

    Store.getInstance()
        .load()
        .then((loaded) => {
            // Not chosen yet who you are (or skipped): ask once
            if (loaded && !Store.getInstance().hasChosen) {
                Sheet.getInstance().open(Sheet.getInstance().signIn);
            }
        });
});

// Installable app (PWA): offline shell, never caches the API
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch((error) => cWarn('SW', error));
    });
}
