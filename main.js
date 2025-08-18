// Galgame Story Editor
// This script manages project data, UI bindings and preview functionality.

(() => {
  // Project data model
  const project = {
    nodes: [],
    startNodeId: null,
    // 全局角色库，用于统一管理角色
    characterLibrary: [],
  };

  //

  // DOM elements
  // 流程图相关容器
  const flowchartContainer = document.getElementById('flowchartContainer');
  const flowchartLines = document.getElementById('flowchartLines');
  // 保存节点元素用于计算连线
  let flowNodeElements = {};

  // 不再使用节点列表，保留变量以兼容旧函数
  const nodeListEl = null;
  const addNodeBtn = document.getElementById('addNodeBtn');
  const exportProjectBtn = document.getElementById('exportProjectBtn');
  const exportGameBtn = document.getElementById('exportGameBtn');
  const startPreviewBtn = document.getElementById('startPreviewBtn');

  // 角色库管理相关元素
  const manageCharactersBtn = document.getElementById('manageCharactersBtn');
  const characterLibraryModal = document.getElementById('characterLibraryModal');
  const libraryListEl = document.getElementById('libraryList');
  const addLibraryCharBtn = document.getElementById('addLibraryCharBtn');
  const saveLibraryBtn = document.getElementById('saveLibraryBtn');

  const editorTitleEl = document.getElementById('editorTitle');
  const editorContentEl = document.getElementById('editorContent');
  const nodeTitleInput = document.getElementById('nodeTitle');
  const backgroundUrlInput = document.getElementById('backgroundUrl');

  const characterListEl = document.getElementById('characterList');
  const addCharacterBtn = document.getElementById('addCharacterBtn');

  const dialogueListEl = document.getElementById('dialogueList');
  const addDialogueBtn = document.getElementById('addDialogueBtn');

  const optionsListEl = document.getElementById('optionsList');
  const addOptionBtn = document.getElementById('addOptionBtn');

  const saveNodeBtn = document.getElementById('saveNodeBtn');
  const previewNodeBtn = document.getElementById('previewNodeBtn');
  const deleteNodeBtn = document.getElementById('deleteNodeBtn');

  const previewOverlay = document.getElementById('previewOverlay');
  const previewBackground = document.getElementById('previewBackground');
  const previewContent = document.getElementById('previewContent');

  let currentNodeId = null;

  // ------------------ Character Library Handling ------------------

  /**
   * 打开角色库管理模态框，并渲染当前角色库列表。
   */
  function openCharacterLibrary() {
    renderCharacterLibrary();
    characterLibraryModal.classList.remove('hidden');
  }

  /**
   * 关闭角色库管理模态框。
   */
  function closeCharacterLibrary() {
    characterLibraryModal.classList.add('hidden');
    // 更新当前节点的对话角色下拉列表（如有）
    if (currentNodeId) {
      renderDialogueList();
    }
  }

  /**
   * 渲染角色库列表。
   * 遍历 project.characterLibrary 并创建输入行。
   */
  function renderCharacterLibrary() {
    // 清除现有条目
    libraryListEl.innerHTML = '';
    project.characterLibrary.forEach((char, index) => {
      const item = document.createElement('div');
      item.className = 'library-item';
      // 名字
      const nameLabel = document.createElement('label');
      nameLabel.textContent = '角色名';
      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.value = char.name || '';
      nameInput.onchange = () => {
        char.name = nameInput.value;
      };
      nameLabel.appendChild(nameInput);
      item.appendChild(nameLabel);
      // 立绘链接
      const spriteLabel = document.createElement('label');
      spriteLabel.textContent = '立绘链接';
      const spriteInput = document.createElement('input');
      spriteInput.type = 'text';
      spriteInput.value = char.sprite || '';
      spriteInput.onchange = () => {
        char.sprite = spriteInput.value;
      };
      spriteLabel.appendChild(spriteInput);
      item.appendChild(spriteLabel);
      // 描述信息（可选）
      const descLabel = document.createElement('label');
      descLabel.textContent = '描述';
      const descInput = document.createElement('textarea');
      descInput.rows = 2;
      descInput.value = char.description || '';
      descInput.onchange = () => {
        char.description = descInput.value;
      };
      descLabel.appendChild(descInput);
      item.appendChild(descLabel);
      // 删除按钮
      const removeBtn = document.createElement('button');
      removeBtn.className = 'remove-btn';
      removeBtn.type = 'button';
      removeBtn.textContent = '删除';
      removeBtn.onclick = () => {
        project.characterLibrary.splice(index, 1);
        renderCharacterLibrary();
      };
      item.appendChild(removeBtn);
      libraryListEl.appendChild(item);
    });
  }

  /**
   * 向角色库添加一个新角色。
   */
  function addLibraryCharacter() {
    project.characterLibrary.push({ name: '', sprite: '', description: '' });
    renderCharacterLibrary();
  }

  // Utility to create unique IDs
  function createNodeId() {
    return 'node_' + Math.random().toString(36).substr(2, 9);
  }

  // ------------------ Project and UI Helpers ------------------

  function updateNodeList() {
    // 更新流程图
    renderFlowchart();
  }

  /**
   * 绘制流程图，包括节点盒子和连线。
   * 节点位置保存在 node.x/node.y 中，可拖动改变。
   */
  function renderFlowchart() {
    if (!flowchartContainer) return;
    flowchartContainer.innerHTML = '';
    flowNodeElements = {};
    // 创建每个节点的视觉盒子
    project.nodes.forEach(node => {
      const el = document.createElement('div');
      el.className = 'flow-node' + (node.id === currentNodeId ? ' selected' : '');
      el.textContent = node.title || node.id;
      // 将节点 id 存储在 dataset 中，便于通过 DOM 元素查找对应节点
      el.dataset.nodeId = node.id;
      // 读取或默认位置
      const x = typeof node.x === 'number' ? node.x : 50;
      const y = typeof node.y === 'number' ? node.y : 50;
      node.x = x;
      node.y = y;
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      // 禁用右键菜单，用于连接操作
      el.oncontextmenu = (ev) => {
        ev.preventDefault();
      };
      // 鼠标按下：左键拖动节点，右键或按下shift/ctrl键拖动连接
      el.onmousedown = (e) => {
        // 右键或按下 Ctrl 键：开始连接
        if (e.button === 2 || e.ctrlKey) {
          startConnection(e, node);
          return;
        }
        // 左键拖动节点
        const startX = e.clientX;
        const startY = e.clientY;
        const initX = node.x;
        const initY = node.y;
        let dragged = false;
        function onMouseMove(ev) {
          dragged = true;
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          node.x = initX + dx;
          node.y = initY + dy;
          el.style.left = node.x + 'px';
          el.style.top = node.y + 'px';
          drawConnections();
        }
        function onMouseUp(ev) {
          document.removeEventListener('mousemove', onMouseMove);
          document.removeEventListener('mouseup', onMouseUp);
          if (!dragged) {
            // 认为是点击，选择节点
            selectNode(node.id);
          }
        }
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
        e.preventDefault();
      };
      flowchartContainer.appendChild(el);
      flowNodeElements[node.id] = el;
    });
    // 绘制连线
    drawConnections();
  }

  /**
   * 根据节点之间的选项绘制连接线。
   * 计算节点中心点位置并在 SVG 中绘制直线。
   */
  function drawConnections() {
    if (!flowchartLines) return;
    // 清空现有线条
    while (flowchartLines.firstChild) {
      flowchartLines.removeChild(flowchartLines.firstChild);
    }
    const wrapperRect = flowchartContainer.getBoundingClientRect();
    project.nodes.forEach(node => {
      if (!node.options) return;
      node.options.forEach(opt => {
        const target = project.nodes.find(n => n.id === opt.next);
        if (!target) return;
        const elStart = flowNodeElements[node.id];
        const elEnd = flowNodeElements[target.id];
        if (!elStart || !elEnd) return;
        const rectStart = elStart.getBoundingClientRect();
        const rectEnd = elEnd.getBoundingClientRect();
        const startX = rectStart.left + rectStart.width / 2 - wrapperRect.left;
        const startY = rectStart.top + rectStart.height / 2 - wrapperRect.top;
        const endX = rectEnd.left + rectEnd.width / 2 - wrapperRect.left;
        const endY = rectEnd.top + rectEnd.height / 2 - wrapperRect.top;
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', startX);
        line.setAttribute('y1', startY);
        line.setAttribute('x2', endX);
        line.setAttribute('y2', endY);
        line.setAttribute('stroke', '#3f51b5');
        line.setAttribute('stroke-width', '2');
        flowchartLines.appendChild(line);
      });
    });
  }

  /**
   * 开始拖拽连接操作。
   * 当用户按下右键或按下 Ctrl 键时调用。
   * @param {MouseEvent} e 鼠标事件
   * @param {Object} sourceNode 起始节点对象
   */
  function startConnection(e, sourceNode) {
    // 创建一条临时连线，用于指示拖拽连接
    const wrapperRect = flowchartContainer.getBoundingClientRect();
    // 计算起点坐标（节点中心）
    const sourceEl = flowNodeElements[sourceNode.id];
    if (!sourceEl) return;
    const srcRect = sourceEl.getBoundingClientRect();
    const startX = srcRect.left + srcRect.width / 2 - wrapperRect.left;
    const startY = srcRect.top + srcRect.height / 2 - wrapperRect.top;
    // 创建临时线
    const tempLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    tempLine.setAttribute('x1', startX);
    tempLine.setAttribute('y1', startY);
    tempLine.setAttribute('x2', startX);
    tempLine.setAttribute('y2', startY);
    tempLine.setAttribute('stroke', '#999');
    tempLine.setAttribute('stroke-width', '2');
    tempLine.setAttribute('stroke-dasharray', '4,2');
    flowchartLines.appendChild(tempLine);
    // 鼠标移动更新临时线
    function onMouseMove(ev) {
      const curX = ev.clientX - wrapperRect.left;
      const curY = ev.clientY - wrapperRect.top;
      tempLine.setAttribute('x2', curX);
      tempLine.setAttribute('y2', curY);
    }
    // 鼠标释放完成连接
    function onMouseUp(ev) {
      // 移除监听
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      // 移除临时线
      if (tempLine && tempLine.parentNode) {
        tempLine.parentNode.removeChild(tempLine);
      }
      // 判断释放点是否落在另一个节点上
      const targetEl = document.elementFromPoint(ev.clientX, ev.clientY);
      if (!targetEl) return;
      // 遍历直到找到具有 nodeId 的元素
      let nodeEl = targetEl;
      while (nodeEl && nodeEl !== flowchartContainer && !nodeEl.dataset.nodeId) {
        nodeEl = nodeEl.parentElement;
      }
      if (nodeEl && nodeEl.dataset && nodeEl.dataset.nodeId) {
        const targetId = nodeEl.dataset.nodeId;
        // 不允许连接自身
        if (targetId !== sourceNode.id) {
          const targetNode = project.nodes.find(n => n.id === targetId);
          if (targetNode) {
            // 在源节点的选项列表中添加一个选项指向目标节点
            // 默认文本使用目标节点标题或 id
            const defaultText = targetNode.title ? `前往 ${targetNode.title}` : '下一节点';
            // 如果源节点还没有 options，则初始化
            if (!sourceNode.options) sourceNode.options = [];
            sourceNode.options.push({ text: defaultText, next: targetId });
            // 更新 UI：选项列表和连线
            if (sourceNode.id === currentNodeId) {
              renderOptionsList();
            }
            drawConnections();
          }
        }
      }
    }
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    // 防止默认行为
    e.preventDefault();
  }

  function selectNode(id) {
    const node = project.nodes.find(n => n.id === id);
    if (!node) return;
    currentNodeId = id;
    // Highlight selection
    updateNodeList();
    // Populate editor
    editorTitleEl.textContent = `正在编辑 ${node.title || id}`;
    editorContentEl.classList.remove('hidden');
    nodeTitleInput.value = node.title || '';
    backgroundUrlInput.value = node.background || '';
    // Render characters, dialogues, options
    renderCharacterList();
    renderDialogueList();
    renderOptionsList();
  }

  function addNode() {
    const id = createNodeId();
    const newNode = {
      id,
      title: `节点 ${project.nodes.length + 1}`,
      background: '',
      characters: [],
      dialogues: [],
      options: [],
      // 默认位置按序排列，横向间隔 150 像素，纵向 50 像素
      x: 50 + project.nodes.length * 150,
      y: 50,
    };
    project.nodes.push(newNode);
    if (!project.startNodeId) {
      project.startNodeId = id;
    }
    updateNodeList();
    selectNode(id);
  }

  function deleteNode() {
    if (!currentNodeId) return;
    const idx = project.nodes.findIndex(n => n.id === currentNodeId);
    if (idx === -1) return;
    if (!confirm('确定删除该节点？')) return;
    project.nodes.splice(idx, 1);
    // Remove options referencing this node
    project.nodes.forEach(n => {
      n.options = n.options.filter(opt => opt.next !== currentNodeId);
    });
    if (project.startNodeId === currentNodeId) {
      project.startNodeId = project.nodes.length ? project.nodes[0].id : null;
    }
    currentNodeId = null;
    updateNodeList();
    editorContentEl.classList.add('hidden');
    editorTitleEl.textContent = '请选择一个节点进行编辑';
  }

  function saveCurrentNode() {
    if (!currentNodeId) return;
    const node = project.nodes.find(n => n.id === currentNodeId);
    if (!node) return;
    node.title = nodeTitleInput.value.trim() || node.id;
    node.background = backgroundUrlInput.value.trim();
    node.characters = collectCharacters();
    node.dialogues = collectDialogues();
    node.options = collectOptions();
    updateNodeList();
    alert('节点已保存。');
  }

  // ------------------ Character handling ------------------

  function renderCharacterList() {
    // Clear existing items except header and add button
    // Remove all character-item elements
    Array.from(characterListEl.querySelectorAll('.character-item')).forEach(el => el.remove());
    const node = project.nodes.find(n => n.id === currentNodeId);
    if (!node) return;
    node.characters.forEach((char, index) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'character-item';
      // Name input
      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.placeholder = '角色名';
      nameInput.value = char.name;
      nameInput.onchange = () => {
        char.name = nameInput.value;
      };
      wrapper.appendChild(nameInput);
      // Sprite URL input
      const spriteInput = document.createElement('input');
      spriteInput.type = 'text';
      spriteInput.placeholder = '立绘链接';
      spriteInput.value = char.sprite || '';
      spriteInput.onchange = () => {
        char.sprite = spriteInput.value;
      };
      wrapper.appendChild(spriteInput);
      // Remove button
      const removeBtn = document.createElement('button');
      removeBtn.className = 'remove-btn';
      removeBtn.textContent = '删除';
      removeBtn.onclick = () => {
        node.characters.splice(index, 1);
        renderCharacterList();
      };
      wrapper.appendChild(removeBtn);
      characterListEl.insertBefore(wrapper, addCharacterBtn);
    });
  }

  function addCharacter() {
    const node = project.nodes.find(n => n.id === currentNodeId);
    if (!node) return;
    node.characters.push({ name: '', sprite: '' });
    renderCharacterList();
  }

  function collectCharacters() {
    const node = project.nodes.find(n => n.id === currentNodeId);
    return node ? node.characters.map(c => ({ name: c.name, sprite: c.sprite })) : [];
  }

  // ------------------ Dialogue handling ------------------

  function renderDialogueList() {
    Array.from(dialogueListEl.querySelectorAll('.dialogue-item')).forEach(el => el.remove());
    const node = project.nodes.find(n => n.id === currentNodeId);
    if (!node) return;
    node.dialogues.forEach((dlg, index) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'dialogue-item';
      // Character select
      const charSelect = document.createElement('select');
      // 第一项为旁白
      const defaultOption = document.createElement('option');
      defaultOption.value = '';
      defaultOption.textContent = '[旁白]';
      charSelect.appendChild(defaultOption);
      // 从全局角色库加载选项
      project.characterLibrary.forEach(ch => {
        const opt = document.createElement('option');
        opt.value = ch.name;
        opt.textContent = ch.name;
        charSelect.appendChild(opt);
      });
      charSelect.value = dlg.character || '';
      charSelect.onchange = () => {
        dlg.character = charSelect.value;
      };
      wrapper.appendChild(charSelect);
      // Text input
      const textInput = document.createElement('input');
      textInput.type = 'text';
      textInput.placeholder = '对话文本';
      textInput.value = dlg.text;
      textInput.onchange = () => {
        dlg.text = textInput.value;
      };
      wrapper.appendChild(textInput);
      // Remove button
      const removeBtn = document.createElement('button');
      removeBtn.className = 'remove-btn';
      removeBtn.textContent = '删除';
      removeBtn.onclick = () => {
        node.dialogues.splice(index, 1);
        renderDialogueList();
      };
      wrapper.appendChild(removeBtn);
      dialogueListEl.insertBefore(wrapper, addDialogueBtn);
    });
  }

  function addDialogue() {
    const node = project.nodes.find(n => n.id === currentNodeId);
    if (!node) return;
    node.dialogues.push({ character: '', text: '' });
    renderDialogueList();
  }

  function collectDialogues() {
    const node = project.nodes.find(n => n.id === currentNodeId);
    return node ? node.dialogues.map(d => ({ character: d.character, text: d.text })) : [];
  }

  // ------------------ Options handling ------------------

  function updateOptionTargetSelect(selectEl, currentVal) {
    // Clear and repopulate options
    selectEl.innerHTML = '';
    project.nodes.forEach(n => {
      const opt = document.createElement('option');
      opt.value = n.id;
      opt.textContent = n.title || n.id;
      selectEl.appendChild(opt);
    });
    if (currentVal) {
      selectEl.value = currentVal;
    }
  }

  function renderOptionsList() {
    Array.from(optionsListEl.querySelectorAll('.option-item')).forEach(el => el.remove());
    const node = project.nodes.find(n => n.id === currentNodeId);
    if (!node) return;
    node.options.forEach((opt, index) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'option-item';
      // Text input for choice label
      const textInput = document.createElement('input');
      textInput.type = 'text';
      textInput.placeholder = '选项文字';
      textInput.value = opt.text;
      textInput.onchange = () => {
        opt.text = textInput.value;
      };
      wrapper.appendChild(textInput);
      // Target select
      const targetSelect = document.createElement('select');
      updateOptionTargetSelect(targetSelect, opt.next);
      targetSelect.value = opt.next;
      targetSelect.onchange = () => {
        opt.next = targetSelect.value;
      };
      wrapper.appendChild(targetSelect);
      // Remove button
      const removeBtn = document.createElement('button');
      removeBtn.className = 'remove-btn';
      removeBtn.textContent = '删除';
      removeBtn.onclick = () => {
        node.options.splice(index, 1);
        renderOptionsList();
      };
      wrapper.appendChild(removeBtn);
      optionsListEl.insertBefore(wrapper, addOptionBtn);
    });
  }

  function addOption() {
    const node = project.nodes.find(n => n.id === currentNodeId);
    if (!node) return;
    // Set default next target to first node
    const defaultNext = project.nodes.length ? project.nodes[0].id : '';
    node.options.push({ text: '', next: defaultNext });
    renderOptionsList();
  }

  function collectOptions() {
    const node = project.nodes.find(n => n.id === currentNodeId);
    return node ? node.options.map(opt => ({ text: opt.text, next: opt.next })) : [];
  }

  // ------------------ Preview functionality ------------------

  function showPreview(nodeId) {
    const node = project.nodes.find(n => n.id === nodeId);
    if (!node) {
      alert('未找到节点。');
      return;
    }
    // Save current scroll position to restore later if needed
    // Setup preview overlay
    previewOverlay.classList.remove('hidden');
    previewBackground.style.backgroundImage = node.background ? `url('${node.background}')` : 'none';
    // Copy dialogues and options so we can iterate without modifying the original
    let dialogueIndex = 0;

    function displayNextDialogue() {
      // Clear content
      previewContent.innerHTML = '';
      if (dialogueIndex < node.dialogues.length) {
        const dlg = node.dialogues[dialogueIndex];
        const container = document.createElement('div');
        const textWrapper = document.createElement('div');
        textWrapper.className = 'dialogue-text';
        if (dlg.character) {
          const nameSpan = document.createElement('span');
          nameSpan.className = 'character-name';
          nameSpan.textContent = dlg.character;
          textWrapper.appendChild(nameSpan);
        }
        const textSpan = document.createElement('span');
        textSpan.textContent = dlg.text;
        textWrapper.appendChild(textSpan);
        container.appendChild(textWrapper);
        previewContent.appendChild(container);
        // Wait for click to advance
        previewContent.onclick = () => {
          dialogueIndex++;
          displayNextDialogue();
        };
      } else {
        // End of dialogue lines: show choices
        previewContent.onclick = null;
        renderChoices();
      }
    }

    function renderChoices() {
      previewContent.innerHTML = '';
      // If no choices, end preview
      if (!node.options || node.options.length === 0) {
        const endMessage = document.createElement('div');
        endMessage.textContent = '该分支结束。（点击关闭）';
        previewContent.appendChild(endMessage);
        previewContent.onclick = () => {
          hidePreview();
        };
        return;
      }
      const choiceContainer = document.createElement('div');
      choiceContainer.className = 'choice-buttons';
      node.options.forEach(opt => {
        const btn = document.createElement('button');
        btn.textContent = opt.text || '...';
        btn.onclick = (e) => {
          e.stopPropagation();
          showPreview(opt.next);
        };
        choiceContainer.appendChild(btn);
      });
      previewContent.appendChild(choiceContainer);
    }

    // Start
    displayNextDialogue();
  }

  function hidePreview() {
    previewOverlay.classList.add('hidden');
    previewContent.innerHTML = '';
    previewBackground.style.backgroundImage = 'none';
  }

  // ------------------ Export functionality ------------------

  function exportProject() {
    const dataStr = JSON.stringify(project, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'galgame_project.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /**
   * Export a standalone HTML file containing the game runtime and the current project data.
   * The generated HTML contains embedded CSS and JavaScript so that the user can open
   * the file locally and play the visual novel without the editor. The runtime is a
   * simplified version of the preview system.
   */
  function exportGameHtml() {
    if (!project.startNodeId) {
      alert('项目中至少需要一个节点才能导出。');
      return;
    }
    const gameTemplate = (projectData) => `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Galgame 游戏</title>
  <style>
    body, html { margin: 0; padding: 0; height: 100%; font-family: sans-serif; background: #000; color: #fff; }
    #gameBackground { position: absolute; top: 0; left: 0; width: 100%; height: 100%; background-size: cover; background-position: center; filter: blur(1px); z-index: -1; }
    #gameContent { position: absolute; bottom: 0; left: 0; width: 100%; padding: 1rem; background: rgba(0, 0, 0, 0.6); box-sizing: border-box; }
    .dialogue-text { font-size: 1.2rem; margin-bottom: 1rem; }
    .character-name { font-weight: bold; margin-right: 0.5rem; color: #ffeb3b; }
    .choice-buttons button { margin-right: 0.5rem; margin-top: 0.5rem; padding: 0.5rem 1rem; background: #f5a623; color: #fff; border: none; border-radius: 4px; cursor: pointer; }
    .choice-buttons button:hover { background: #f57c00; }
  </style>
</head>
<body>
  <div id="gameBackground"></div>
  <div id="gameContent"></div>
  <script>
    const project = ${JSON.stringify(projectData, null, 2)};
    let currentNodeId = project.startNodeId;
    const backgroundEl = document.getElementById('gameBackground');
    const contentEl = document.getElementById('gameContent');
    function showNode(nodeId) {
      const node = project.nodes.find(n => n.id === nodeId);
      if (!node) return;
      currentNodeId = nodeId;
      backgroundEl.style.backgroundImage = node.background ? 'url(' + node.background + ')' : 'none';
      let dialogueIndex = 0;
      function displayNext() {
        contentEl.innerHTML = '';
        if (dialogueIndex < (node.dialogues ? node.dialogues.length : 0)) {
          const dlg = node.dialogues[dialogueIndex];
          const textEl = document.createElement('div');
          textEl.className = 'dialogue-text';
          if (dlg.character) {
            const nameSpan = document.createElement('span');
            nameSpan.className = 'character-name';
            nameSpan.textContent = dlg.character;
            textEl.appendChild(nameSpan);
          }
          const textSpan = document.createElement('span');
          textSpan.textContent = dlg.text;
          textEl.appendChild(textSpan);
          contentEl.appendChild(textEl);
          contentEl.onclick = () => {
            dialogueIndex++;
            displayNext();
          };
        } else {
          // Present choices
          contentEl.onclick = null;
          if (!node.options || node.options.length === 0) {
            const endMsg = document.createElement('div');
            // 中文提示分支结束
            endMsg.textContent = '该分支结束。';
            contentEl.appendChild(endMsg);
            return;
          }
          const choicesEl = document.createElement('div');
          choicesEl.className = 'choice-buttons';
          node.options.forEach(opt => {
            const btn = document.createElement('button');
            btn.textContent = opt.text || '...';
            btn.onclick = (e) => {
              e.stopPropagation();
              showNode(opt.next);
            };
            choicesEl.appendChild(btn);
          });
          contentEl.appendChild(choicesEl);
        }
      }
      displayNext();
    }
    // Start the game
    showNode(currentNodeId);
  </script>
</body>
</html>`;
    const htmlContent = gameTemplate(project);
    const blob = new Blob([htmlContent], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'galgame_game.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ------------------ Event bindings ------------------

  addNodeBtn.addEventListener('click', addNode);
  exportProjectBtn.addEventListener('click', exportProject);
  startPreviewBtn.addEventListener('click', () => {
    if (!project.startNodeId) {
      alert('还没有任何节点。');
    } else {
      showPreview(project.startNodeId);
    }
  });
  exportGameBtn.addEventListener('click', exportGameHtml);
  addCharacterBtn.addEventListener('click', addCharacter);
  addDialogueBtn.addEventListener('click', addDialogue);
  addOptionBtn.addEventListener('click', addOption);
  saveNodeBtn.addEventListener('click', saveCurrentNode);
  previewNodeBtn.addEventListener('click', () => {
    if (currentNodeId) showPreview(currentNodeId);
  });
  deleteNodeBtn.addEventListener('click', deleteNode);
  previewOverlay.addEventListener('click', (e) => {
    // Clicking outside preview content closes preview
    if (e.target === previewOverlay) {
      hidePreview();
    }
  });

  // 角色库事件绑定
  manageCharactersBtn.addEventListener('click', openCharacterLibrary);
  addLibraryCharBtn.addEventListener('click', addLibraryCharacter);
  saveLibraryBtn.addEventListener('click', closeCharacterLibrary);

  // Initialize with an empty node for demonstration
  addNode();
})();