async function refreshComplaints() {
  const res = await fetch('/api/complaints');
  const data = await res.json();
  document.getElementById('complaintsSummary').textContent =
    `Ingested: ${data.complaints.length} | Quarantined: ${data.quarantine.length}`;
  const tbody = document.querySelector('#complaintsTable tbody');
  tbody.innerHTML = '';
  for (const row of data.complaints) {
    const tr = document.createElement('tr');
    [row.complaint_id, row.state, row.category, row.crime_info].forEach((val) => {
      const td = document.createElement('td');
      td.textContent = String(val || '');
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  }
}

async function refreshIndicators() {
  const t = document.getElementById('typeFilter').value;
  const res = await fetch(`/api/indicators${t ? `?indicator_type=${encodeURIComponent(t)}` : ''}`);
  const data = await res.json();
  const tbody = document.querySelector('#indicatorsTable tbody');
  tbody.innerHTML = '';
  for (const row of data.indicators) {
    const tr = document.createElement('tr');
    [row.type, row.raw_value, row.normalized_value, row.confidence, row.source_stage, row.complaint_id].forEach((val) => {
      const td = document.createElement('td');
      td.textContent = String(val || '');
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  }
}

document.getElementById('uploadForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const file = document.getElementById('fileInput').files[0];
  if (!file) return;
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch('/api/ingest', { method: 'POST', body: fd });
  document.getElementById('ingestStatus').textContent = JSON.stringify(await res.json(), null, 2);
  await refreshComplaints();
});

document.getElementById('extractBtn').addEventListener('click', async () => {
  await fetch('/api/extract', { method: 'POST' });
  await refreshIndicators();
});

document.getElementById('typeFilter').addEventListener('change', refreshIndicators);
refreshComplaints();
refreshIndicators();
