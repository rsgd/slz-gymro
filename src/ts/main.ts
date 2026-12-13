import '@styles/main.scss';

import { onReady } from '@ts/humans/helper';
import Store from '@ts/slz/store';
import Schedule from '@ts/slz/schedule';
import Sheet from '@ts/slz/sheet';
import Who from '@ts/slz/who';
import NavFilter from '@ts/slz/nav-filter';
import Toast from '@ts/slz/toast';

onReady(() => {
    // UI components subscribe to store events, so they initialize first
    Toast.getInstance();
    Sheet.getInstance();
    Schedule.getInstance();
    Who.getInstance();
    NavFilter.getInstance();

    Store.getInstance()
        .load()
        .then((loaded) => {
            if (loaded && !Store.getInstance().me) {
                Sheet.getInstance().open('who');
            }
        });
});
