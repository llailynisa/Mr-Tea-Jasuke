# Log Server Lokal & Automated Test (Jest)

## A. Bukti Menjalankan Server Lokal (`npm run dev`)

```text
coding\Mr-Tea-Jasuke\backend> npm run dev

> mr-tea-jasuke-backend@1.0.0 dev
> nodemon src/server.js

[nodemon] 3.1.14
[nodemon] to restart at any time, enter `rs`
[nodemon] watching path(s): *.*
[nodemon] watching extensions: js,mjs,cjs,json
[nodemon] starting `node src/server.js`
[SERVER] Berjalan di port 3000 (development)
GET /api/v1/health 200 47.704 ms - 158
POST /api/v1/auth/login 200 290.958 ms - 395
```

## B. Hasil Automated Test (`npm test`)

```text
(.venv) PS C:\Users\Lenovo\Documents\Kuliah\Dicoding\Mr-Tea-Jasuke\backend> npm test

> mr-tea-jasuke-backend@1.0.0 test
> node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand

(node:50696) ExperimentalWarning: VM Modules is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
 PASS  tests/integration/shift-flow.test.js
 PASS  tests/unit/validators.test.js
 PASS  tests/integration/order-stock.test.js
 PASS  tests/integration/auth.test.js
 PASS  tests/integration/ai-proxy.test.js

Test Suites: 5 passed, 5 total
Tests:       26 passed, 26 total
Snapshots:   0 total
Time:        4.632 s, estimated 8 s
```