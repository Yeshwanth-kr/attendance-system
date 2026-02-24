import readline from 'readline';

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:4000';
const SAMPLE_BARCODES = (process.env.SAMPLE_BARCODES || 'EMP001,EMP002,EMP003')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  prompt: 'scanner> '
});

async function sendScan(barcode, terminalId) {
  try {
    const response = await fetch(`${API_BASE_URL}/api/scan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ barcode, terminalId })
    });

    const body = await response.json();
    if (!response.ok) {
      console.log(`[ERROR] ${response.status} ${body.error || 'Unknown error'}`);
      return;
    }

    const event = body.data;
    console.log(
      `[OK] ${event.direction} ${event.employee?.name || event.barcode_id} @ ${new Date(event.timestamp).toLocaleString()}`
    );
  } catch (error) {
    console.log(`[ERROR] Request failed: ${error.message}`);
  }
}

async function runDemo() {
  for (let index = 0; index < 6; index += 1) {
    const barcode = SAMPLE_BARCODES[index % SAMPLE_BARCODES.length];
    const terminalId = index % 2 === 0 ? 'in' : 'out';
    await sendScan(barcode, terminalId);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

console.log('Mock scanner started.');
console.log('Commands:');
console.log('  <barcode> <in|out>     Send a scan');
console.log('  demo                   Send sample scans');
console.log('  exit                   Quit');
rl.prompt();

rl.on('line', async (line) => {
  const input = line.trim();

  if (!input) {
    rl.prompt();
    return;
  }

  if (input === 'exit') {
    rl.close();
    return;
  }

  if (input === 'demo') {
    await runDemo();
    rl.prompt();
    return;
  }

  const [barcode, terminalId] = input.split(/\s+/);

  if (!barcode || !terminalId) {
    console.log('Usage: <barcode> <in|out>');
    rl.prompt();
    return;
  }

  await sendScan(barcode, terminalId);
  rl.prompt();
});

rl.on('close', () => {
  console.log('Mock scanner stopped.');
  process.exit(0);
});
