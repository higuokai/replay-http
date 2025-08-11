let requestsCache = [];
let selectedRequest = null;

const requestTableBodyEl = document.getElementById('iuv-table-body');
const sendButton = document.getElementById('iuv-send-btn');
const loadButton = document.getElementById('iuv-load-btn');
const clearButton = document.getElementById('iuv-clear-btn');
const loadingEl = document.getElementById('iuv-loading');
const errorEl = document.getElementById('iuv-error');

function showLoading(show) {
  if (loadingEl) loadingEl.style.display = show ? 'block' : 'none';
}
function showError(msg) {
  if (errorEl) {
    errorEl.textContent = msg;
    errorEl.style.display = msg ? 'block' : 'none';
  }
}
function clearResponse() {
  document.getElementById('iuv-response-body').textContent = '';
  document.getElementById('iuv-url').value = '';
}
function clearError() {
  showError('');
}


// 渲染请求列表
function renderRequests(requests) {
  // 清空表格内容
  requestTableBodyEl.innerHTML = '';

  // 遍历请求数据并生成行
  requests.forEach((request, index) => {
      const row = document.createElement('tr');
      row.className = index % 2 === 0 ? '' : 'odd';

      const nameCell = document.createElement('td');
      nameCell.textContent = request.request.url;
      row.appendChild(nameCell);

      const statusCell = document.createElement('td');
      statusCell.textContent = request.response.status;
      row.appendChild(statusCell);

      const typeCell = document.createElement('td');
      // 优化 key 命名
      typeCell.textContent = request.resourceType || request._resourceType || '';
      row.appendChild(typeCell);

      // 将行添加到表格主体
      requestTableBodyEl.appendChild(row);
  });
}


loadButton.addEventListener('click', () => {
  // 清空缓存
  requestsCache = [];
  clearResponse();
  clearError();
  showLoading(true);
  chrome.devtools.network.getHAR((harLog) => {
    showLoading(false);
    if (!harLog || !harLog.entries) {
      showError('无法获取请求列表');
      return;
    }
    const entries = harLog.entries;
    // 渲染请求列表
    requestsCache = entries;
    renderRequests(entries);
  });
});

// 清空按钮
if (clearButton) {
  clearButton.addEventListener('click', () => {
    requestsCache = [];
    renderRequests([]);
    clearResponse();
    clearError();
  });
}


// 双击表格, 右侧渲染
requestTableBodyEl.addEventListener('dblclick', (event) => {
  const row = event.target.closest('tr');
  if (row) {
    clearResponse();
    clearError();
    const index = row.rowIndex;
    selectedRequest = requestsCache[index];
    if (selectedRequest) {
      document.getElementById('iuv-url').value = selectedRequest.request.url;
    }
  }
});

// send
sendButton.addEventListener('click', () => {
  document.getElementById('iuv-response-body').textContent = '';
  clearError();
  if (!selectedRequest) {
    showError('请先选择一个请求');
    return;
  }
  const url = document.getElementById('iuv-url').value;
  const { method, headers: rawHeaders, postData } = selectedRequest.request;
  const headers = new Headers();
  rawHeaders.forEach(header => {
    headers.append(header.name, header.value);
  });
  const fetchOptions = {
    method: method,
    headers: headers
  };
  // 处理 Body（仅 POST/PUT/PATCH）
  if (["POST", "PUT", "PATCH"].includes(method)) {
    if (postData) {
      const mimeType = postData.mimeType || 'text/plain';
      const text = postData.text || '';
      if (mimeType.includes('application/json')) {
        try {
          const jsonObj = JSON.parse(text);
          fetchOptions.body = JSON.stringify(jsonObj);
        } catch (e) {
          showError('请求体不是合法 JSON');
          return;
        }
      } else if (mimeType.includes('application/x-www-form-urlencoded')) {
        if (postData.params && postData.params.length > 0) {
          const params = new URLSearchParams();
          postData.params.forEach(p => {
            params.append(p.name, p.value);
          });
          fetchOptions.body = params.toString();
        } else {
          fetchOptions.body = text;
        }
      } else {
        fetchOptions.body = text;
      }
    } else {
      fetchOptions.body = null;
    }
  }
  showLoading(true);
  fetch(url, fetchOptions)
    .then(async (res) => {
      showLoading(false);
      const contentType = res.headers.get('content-type') || '';
      let result;
      if (contentType.includes('application/json')) {
        result = JSON.stringify(await res.json(), null, 2);
      } else {
        result = await res.text();
      }
      document.getElementById('iuv-response-body').textContent = result;
    })
    .catch(err => {
      showLoading(false);
      showError('请求失败: ' + err.message);
    });
});

// 搜索过滤
const searchInput = document.getElementById('iuv-search-input');
if (searchInput) {
  searchInput.addEventListener('input', (event) => {
    if (requestsCache.length === 0) return;
    const filterText = event.target.value.toLowerCase();
    const filteredRequests = requestsCache.filter(request =>
      request.request.url.toLowerCase().includes(filterText)
    );
    renderRequests(filteredRequests);
  });
}

// 清空按钮
document.getElementById('iuv-clear-btn').addEventListener('click', () => {
  requestsCache = [];
  renderRequests([]);
  clearResponse();
});

// filter, 改变事件
document.getElementById('iuv-search-input').addEventListener('input', (event) => {
  if (requestsCache.length === 0) 
    return;
  const filterText = event.target.value.toLowerCase();
  console.log(filterText)
  const filteredRequests = requestsCache.filter(request =>
    request.request.url.toLowerCase().includes(filterText)
  );
  renderRequests(filteredRequests);
});


function resizeTable() {
  const container = document.getElementById('iuv-table-content');
  const header = document.getElementById('iuv-left-header');
  const tableHeader = document.getElementById('iuv-table-header');
  // 计算可用高度
  const availableHeight = window.innerHeight
    - (header?.offsetHeight || 0)
    - (tableHeader?.offsetHeight || 0)
    - 20; // 一些边距

  container.style.height = availableHeight + 'px';
}

// 页面加载后设置
window.addEventListener('load', () => {
  resizeTable();
  resizeResponseBody();
});
// 窗口大小改变时重新计算
window.addEventListener('resize', () => {
  resizeTable();
  resizeResponseBody();
});

// 响应区高度自适应
function resizeResponseBody() {
  const rightPanel = document.getElementById('iuv-right-panel');
  const requestBar = document.getElementById('iuv-request-bar');
  const loadingEl = document.getElementById('iuv-loading');
  const errorEl = document.getElementById('iuv-error');
  const responseBody = document.getElementById('iuv-response-body');

  if (!rightPanel || !responseBody) return;

  // 计算顶部元素高度
  let usedHeight = 0;
  if (requestBar) usedHeight += requestBar.offsetHeight;
  if (loadingEl && loadingEl.style.display !== 'none') usedHeight += loadingEl.offsetHeight;
  if (errorEl && errorEl.style.display !== 'none') usedHeight += errorEl.offsetHeight;

  // 计算responseBody应该占据的高度
  // rightPanel为父容器，减去顶部元素高度和复制按钮的高度（按钮绝对定位不占空间）
  const panelRect = rightPanel.getBoundingClientRect();
  const availableHeight = panelRect.height - usedHeight - 100;
  if (availableHeight > 0) {
    responseBody.style.height = availableHeight + 'px';
    responseBody.style.overflow = 'auto';
  }
}