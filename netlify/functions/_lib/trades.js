/* patch SUBTRADES: the master trade list lives in /trades-core.js (one file for the server, the bid site and the CRM page) */
'use strict';
module.exports = require('../../../trades-core.js');
