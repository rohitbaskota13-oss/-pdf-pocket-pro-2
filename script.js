pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

let uploadedBytes = null;
let currentPage = 1;
let totalPages = 0;
let viewport = null;
let canvasScale = window.innerWidth < 760 ? 1.15 : 1.45;

let selectedX = null;
let selectedY = null;
let items = [];

const pdfInput = document.getElementById("pdfInput");
const pageInfo = document.getElementById("pageInfo");
const pageButtons = document.getElementById("pageButtons");
const statusBox = document.getElementById("status");
const downloadLink = document.getElementById("downloadLink");

const canvas = document.getElementById("pdfCanvas");
const ctx = canvas.getContext("2d");

const sigPad = document.getElementById("signaturePad");
const sigCtx = sigPad.getContext("2d");
let drawing = false;

document.getElementById("dateValue").valueAsDate = new Date();

function resizeSignaturePad() {
  const rect = sigPad.getBoundingClientRect();
  const existing = sigPad.toDataURL("image/png");
  sigPad.width = rect.width || 600;
  sigPad.height = 160;
  sigCtx.lineWidth = 2.8;
  sigCtx.lineCap = "round";
  sigCtx.lineJoin = "round";
  sigCtx.strokeStyle = "#000";

  const img = new Image();
  img.onload = () => sigCtx.drawImage(img, 0, 0, sigPad.width, sigPad.height);
  img.src = existing;
}

setTimeout(resizeSignaturePad, 200);
window.addEventListener("resize", () => {
  canvasScale = window.innerWidth < 760 ? 1.15 : 1.45;
  resizeSignaturePad();
  if (uploadedBytes) renderPage(currentPage);
});

function getSigPoint(e) {
  const rect = sigPad.getBoundingClientRect();
  const point = e.touches ? e.touches[0] : e;
  return {
    x: point.clientX - rect.left,
    y: point.clientY - rect.top
  };
}

function startDraw(e) {
  e.preventDefault();
  drawing = true;
  const p = getSigPoint(e);
  sigCtx.beginPath();
  sigCtx.moveTo(p.x, p.y);
}

function draw(e) {
  if (!drawing) return;
  e.preventDefault();
  const p = getSigPoint(e);
  sigCtx.lineTo(p.x, p.y);
  sigCtx.stroke();
}

function stopDraw(e) {
  if (e) e.preventDefault();
  drawing = false;
}

sigPad.addEventListener("mousedown", startDraw);
sigPad.addEventListener("mousemove", draw);
sigPad.addEventListener("mouseup", stopDraw);
sigPad.addEventListener("mouseleave", stopDraw);
sigPad.addEventListener("touchstart", startDraw, { passive: false });
sigPad.addEventListener("touchmove", draw, { passive: false });
sigPad.addEventListener("touchend", stopDraw, { passive: false });

function clearSignaturePad() {
  sigCtx.clearRect(0, 0, sigPad.width, sigPad.height);
}

document.getElementById("itemType").addEventListener("change", () => {
  const type = document.getElementById("itemType").value;
  document.getElementById("signatureBox").style.display = type === "drawnSignature" ? "block" : "none";

  if (type === "date") {
    document.getElementById("itemText").value = formatDate(document.getElementById("dateValue").value);
    document.getElementById("fontSize").value = 18;
  }

  if (type === "typedSignature") {
    document.getElementById("fontStyle").value = "italic";
    document.getElementById("fontSize").value = 24;
  }
});

document.getElementById("dateValue").addEventListener("change", () => {
  if (document.getElementById("itemType").value === "date") {
    document.getElementById("itemText").value = formatDate(document.getElementById("dateValue").value);
  }
});

function formatDate(value) {
  if (!value) return "";
  const parts = value.split("-");
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

pdfInput.addEventListener("change", async () => {
  const file = pdfInput.files[0];
  if (!file) return;

  uploadedBytes = await file.arrayBuffer();
  currentPage = 1;
  totalPages = 0;
  items = [];
  selectedX = null;
  selectedY = null;
  downloadLink.style.display = "none";
  updateItemsList();

  statusBox.textContent = "Loading PDF preview...";

  try {
    const pdfDoc = await pdfjsLib.getDocument({ data: uploadedBytes.slice(0) }).promise;
    totalPages = pdfDoc.numPages;
    createPageButtons();
    await renderPage(1);
    statusBox.textContent = "PDF loaded. Choose a page and tap where you want to place your signature, date, or text.";
  } catch (error) {
    console.error(error);
    statusBox.textContent = "Could not load PDF. Make sure it is not password protected.";
  }
});

function createPageButtons() {
  pageButtons.innerHTML = "";

  for (let i = 1; i <= totalPages; i++) {
    const btn = document.createElement("button");
    btn.className = "pageBtn";
    btn.textContent = i;
    btn.onclick = () => goToPage(i);
    pageButtons.appendChild(btn);
  }

  updatePageInfo();
}

function updatePageInfo() {
  pageInfo.textContent = totalPages ? `Page ${currentPage} of ${totalPages}` : "No PDF loaded";

  document.querySelectorAll(".pageBtn").forEach((btn, index) => {
    btn.classList.toggle("active", index + 1 === currentPage);
  });
}

async function renderPage(pageNumber) {
  if (!uploadedBytes) return;

  const pdfDoc = await pdfjsLib.getDocument({ data: uploadedBytes.slice(0) }).promise;
  const page = await pdfDoc.getPage(pageNumber);

  viewport = page.getViewport({ scale: canvasScale });
  canvas.width = viewport.width;
  canvas.height = viewport.height;

  await page.render({ canvasContext: ctx, viewport }).promise;

  drawItemsOnPreview();
  updatePageInfo();
}

async function goToPage(pageNumber) {
  if (!uploadedBytes || pageNumber < 1 || pageNumber > totalPages) return;
  currentPage = pageNumber;
  selectedX = null;
  selectedY = null;
  await renderPage(currentPage);
}

async function previousPage() {
  if (currentPage <= 1) return;
  await goToPage(currentPage - 1);
}

async function nextPage() {
  if (currentPage >= totalPages) return;
  await goToPage(currentPage + 1);
}

function getCanvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  const point = event.touches ? event.touches[0] : event;

  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;

  const canvasX = (point.clientX - rect.left) * scaleX;
  const canvasY = (point.clientY - rect.top) * scaleY;

  return { canvasX, canvasY };
}

canvas.addEventListener("click", async (event) => {
  if (!viewport) return;

  const { canvasX, canvasY } = getCanvasPoint(event);

  selectedX = canvasX / canvasScale;
  selectedY = (canvas.height - canvasY) / canvasScale;

  await renderPage(currentPage);

  ctx.beginPath();
  ctx.arc(canvasX, canvasY, 7, 0, Math.PI * 2);
  ctx.fillStyle = "red";
  ctx.fill();

  statusBox.textContent = "Position selected. Now tap Add Selected Item.";
});

function addItem() {
  if (!uploadedBytes) {
    alert("Upload a PDF first.");
    return;
  }

  if (selectedX === null || selectedY === null) {
    alert("Tap the PDF preview first.");
    return;
  }

  const type = document.getElementById("itemType").value;
  let text = document.getElementById("itemText").value.trim();

  if (type === "date") text = formatDate(document.getElementById("dateValue").value);

  if (type !== "drawnSignature" && !text) {
    alert("Please enter text first.");
    return;
  }

  const item = {
    id: Date.now() + Math.random(),
    type,
    text,
    page: currentPage,
    x: selectedX,
    y: selectedY,
    fontStyle: document.getElementById("fontStyle").value,
    fontSize: Number(document.getElementById("fontSize").value || 22),
    sigData: type === "drawnSignature" ? sigPad.toDataURL("image/png") : null,
    sigWidth: Number(document.getElementById("signatureWidth").value || 170)
  };

  items.push(item);
  selectedX = null;
  selectedY = null;
  downloadLink.style.display = "none";

  updateItemsList();
  renderPage(currentPage);
  statusBox.textContent = "Item added. Add more items, undo, delete, or create download.";
}

function undoLast() {
  if (!items.length) return;
  items.pop();
  downloadLink.style.display = "none";
  updateItemsList();
  renderPage(currentPage);
}

function deleteItem(id) {
  items = items.filter(item => item.id !== id);
  downloadLink.style.display = "none";
  updateItemsList();
  renderPage(currentPage);
}

function clearItems() {
  if (!items.length) return;
  if (!confirm("Clear all added signatures, dates, and text?")) return;
  items = [];
  downloadLink.style.display = "none";
  updateItemsList();
  renderPage(currentPage);
}

function updateItemsList() {
  const box = document.getElementById("itemsList");

  if (!items.length) {
    box.innerHTML = "";
    return;
  }

  box.innerHTML = "<h3>Added Items</h3>" + items.map((item, index) => `
    <div class="itemRow">
      <span>${index + 1}. ${labelItem(item)} on page ${item.page}</span>
      <button class="danger" onclick="deleteItem(${item.id})">Delete</button>
    </div>
  `).join("");
}

function labelItem(item) {
  if (item.type === "drawnSignature") return "Hand signature";
  if (item.type === "typedSignature") return `Typed signature: ${escapeHtml(item.text)}`;
  if (item.type === "date") return `Date: ${escapeHtml(item.text)}`;
  return `Text: ${escapeHtml(item.text)}`;
}

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[char]));
}

function drawItemsOnPreview() {
  items.filter(item => item.page === currentPage).forEach(item => {
    const x = item.x * canvasScale;
    const y = canvas.height - item.y * canvasScale;

    if (item.type === "drawnSignature") {
      const img = new Image();
      img.onload = () => {
        const width = item.sigWidth * canvasScale;
        const height = width * 0.35;
        ctx.drawImage(img, x, y - height, width, height);
      };
      img.src = item.sigData;
      return;
    }

    ctx.fillStyle = "red";
    ctx.font = previewFont(item);
    ctx.fillText(item.text, x, y);
  });
}

function previewFont(item) {
  const size = item.fontSize * canvasScale;

  if (item.type === "typedSignature") return `italic ${size}px Georgia`;
  if (item.fontStyle === "times") return `${size}px Times New Roman`;
  if (item.fontStyle === "courier") return `${size}px Courier New`;
  if (item.fontStyle === "bold") return `bold ${size}px Arial`;
  if (item.fontStyle === "italic") return `italic ${size}px Arial`;

  return `${size}px Arial`;
}

async function getPdfFont(pdfDoc, item) {
  if (item.type === "typedSignature") {
    return await pdfDoc.embedFont(PDFLib.StandardFonts.TimesRomanItalic);
  }

  if (item.fontStyle === "times") return await pdfDoc.embedFont(PDFLib.StandardFonts.TimesRoman);
  if (item.fontStyle === "courier") return await pdfDoc.embedFont(PDFLib.StandardFonts.Courier);
  if (item.fontStyle === "bold") return await pdfDoc.embedFont(PDFLib.StandardFonts.HelveticaBold);
  if (item.fontStyle === "italic") return await pdfDoc.embedFont(PDFLib.StandardFonts.HelveticaOblique);

  return await pdfDoc.embedFont(PDFLib.StandardFonts.Helvetica);
}

async function createPDF() {
  if (!uploadedBytes) {
    alert("Upload a PDF first.");
    return;
  }

  if (!items.length) {
    alert("Add at least one item first.");
    return;
  }

  statusBox.textContent = "Creating edited PDF...";

  try {
    const pdfDoc = await PDFLib.PDFDocument.load(uploadedBytes.slice(0));
    const pages = pdfDoc.getPages();

    for (const item of items) {
      if (item.page < 1 || item.page > pages.length) continue;

      const page = pages[item.page - 1];

      if (item.type === "drawnSignature") {
        const png = await pdfDoc.embedPng(item.sigData);
        const width = item.sigWidth;
        const height = width * 0.35;

        page.drawImage(png, {
          x: item.x,
          y: item.y - height,
          width,
          height
        });

        continue;
      }

      const font = await getPdfFont(pdfDoc, item);

      page.drawText(item.text, {
        x: item.x,
        y: item.y,
        size: item.fontSize,
        font,
        color: PDFLib.rgb(0, 0, 0)
      });
    }

    const finalBytes = await pdfDoc.save();
    const blob = new Blob([finalBytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);

    downloadLink.href = url;
    downloadLink.download = "edited-pdf.pdf";
    downloadLink.style.display = "inline-block";
    statusBox.textContent = "Done. Tap Download Edited PDF.";
  } catch (error) {
    console.error(error);
    statusBox.textContent = "Could not create PDF. The file may be protected or too large.";
  }
}
