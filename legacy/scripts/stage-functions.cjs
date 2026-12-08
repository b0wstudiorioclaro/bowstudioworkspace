'use strict';

const { copyFileSync } = require('node:fs');
const { resolve } = require('node:path');
copyFileSync(resolve(__dirname, '../app/domain.js'), resolve(__dirname, '../functions/domain.cjs'));
copyFileSync(resolve(__dirname, '../app/briefing-forms.js'), resolve(__dirname, '../functions/briefing-forms.cjs'));
