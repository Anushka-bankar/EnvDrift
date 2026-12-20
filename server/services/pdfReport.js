const PDFDocument = require('pdfkit');

const COLORS = { critical: '#b91c1c', high: '#c2410c', medium: '#a16207', low: '#1d4ed8', info: '#475569' };

function streamReportPdf(report, res) {
  const doc = new PDFDocument({ margin: 50, size: 'A4', info: { Title: `EnvDrift report - ${report.projectName}` } });
  doc.pipe(res);
  const h = (t) => { doc.moveDown(0.8).fillColor('#4f46e5').fontSize(13).font('Helvetica-Bold').text(t).moveDown(0.3).fillColor('#0f172a').font('Helvetica').fontSize(10); };

  doc.fillColor('#0f172a').fontSize(22).font('Helvetica-Bold').text('EnvDrift');
  doc.fontSize(11).font('Helvetica').fillColor('#475569').text('Deployment Readiness Report');
  doc.moveDown().fillColor('#0f172a').fontSize(10)
    .text(`Project: ${report.projectName}`)
    .text(`Compared: ${report.source.name} (baseline) -> ${report.target.name} (target)`)
    .text(`Generated: ${new Date(report.createdAt).toUTCString()}`);

  h('Readiness score');
  doc.fontSize(26).font('Helvetica-Bold').text(`${report.score.value} / ${report.score.max}`, { continued: true })
    .fontSize(11).font('Helvetica').text(`   status: ${report.score.status}`);
  doc.fontSize(10).text(report.score.verdict);
  const s = report.summary;
  doc.moveDown(0.3).text(`Issues: ${s.issueCount}  |  Critical: ${s.critical}  High: ${s.high}  Medium: ${s.medium}  Low: ${s.low}  Info: ${s.info}  |  Passed checks: ${s.passedChecks}`);

  h('How the score was calculated');
  doc.text('Start at 100 and subtract: ' + report.score.rules.filter((r) => r.penalty).map((r) => `${r.severity} -${r.penalty}`).join(', ') + ' per finding.');
  if (!report.score.deductions.length) doc.text('No deductions were applied.');
  report.score.deductions.forEach((d) => doc.text(`  -${d.penalty}  ${d.findingId}  ${d.reason}`));

  const groups = [['missing', 'Missing variables'], ['modified', 'Modified variables'], ['risk', 'Risky configurations'], ['extra', 'Extra variables'], ['duplicate', 'Duplicate declarations'], ['source', 'Source-code scanning findings']];
  for (const [cat, title] of groups) {
    const items = report.findings.filter((f) => f.category === cat);
    if (!items.length) continue;
    h(`${title} (${items.length})`);
    for (const f of items) {
      doc.font('Helvetica-Bold').fillColor(COLORS[f.severity]).text(`[${f.severity.toUpperCase()}] ${f.title}`, { continued: false });
      doc.font('Helvetica').fillColor('#0f172a').text(f.message || '');
      if (f.locations && f.locations.length) doc.fillColor('#475569').text('Locations: ' + f.locations.slice(0, 5).map((l) => `${l.file}:${l.line}`).join(', ')).fillColor('#0f172a');
      doc.moveDown(0.4);
    }
  }

  if (report.sourceScan && report.sourceScan.scannedAt) {
    h('Source scan');
    doc.text(`Files: ${report.sourceScan.fileNames.join(', ')}`);
    doc.text(`References found: ${report.sourceScan.stats.totalReferences}, distinct variables: ${report.sourceScan.stats.distinctVariables}`);
    report.sourceScan.limitations.forEach((l) => doc.text(`- ${l}`));
  }

  h('Recommendations');
  if (!report.recommendations.length) doc.text('No recommendations - nothing blocking was found.');
  report.recommendations.forEach((r, i) => doc.text(`${i + 1}. ${r}`));

  h('Passed checks');
  report.passedChecks.forEach((c) => doc.text(`- ${c.label}`));

  doc.moveDown().fontSize(8).fillColor('#64748b').text('This is a configuration audit, not a guarantee that an application will deploy successfully. EnvDrift never stores raw secret values; only safe metadata and findings appear in this report.');
  doc.end();
}

module.exports = { streamReportPdf };
