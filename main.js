// Galgame Story Editor
// This script manages project data, UI bindings and preview functionality.

(() => {
  // Project data model
  const project = {
    // 章节列表，每个章节包含多个节点及开头信息
    chapters: [],
    // 整个项目的起始章节 ID
    startChapterId: null,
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
  // 文件输入：背景图片与 BGM
  const backgroundFileInput = document.getElementById('backgroundFile');
  const bgmFileInput = document.getElementById('bgmFile');

  // 旧的节点角色元素已废弃
  // const characterListEl = document.getElementById('characterList');
  // const addCharacterBtn = document.getElementById('addCharacterBtn');

  const dialogueListEl = document.getElementById('dialogueList');
  const addDialogueBtn = document.getElementById('addDialogueBtn');

  const optionsListEl = document.getElementById('optionsList');
  const addOptionBtn = document.getElementById('addOptionBtn');

  const saveNodeBtn = document.getElementById('saveNodeBtn');
  const previewNodeBtn = document.getElementById('previewNodeBtn');
  const deleteNodeBtn = document.getElementById('deleteNodeBtn');

  // 新增：保存/导入工程按钮和文件输入
  const saveProjectBtn = document.getElementById('saveProjectBtn');
  const importProjectBtn = document.getElementById('importProjectBtn');
  const importProjectFile = document.getElementById('importProjectFile');

  // 章节相关元素
  const addChapterBtn = document.getElementById('addChapterBtn');
  const chapterListEl = document.getElementById('chapterList');
  const chapterEditorEl = document.getElementById('chapterEditor');
  const chapterTitleInput = document.getElementById('chapterTitle');
  const chapterIntroTitleInput = document.getElementById('chapterIntroTitle');
  const chapterIntroDescInput = document.getElementById('chapterIntroDesc');
  const chapterIntroBgInput = document.getElementById('chapterIntroBg');
  const chapterIntroBgmInput = document.getElementById('chapterIntroBgm');
  const saveChapterBtn = document.getElementById('saveChapterBtn');
  const previewChapterBtn = document.getElementById('previewChapterBtn');

  const previewOverlay = document.getElementById('previewOverlay');
  const previewBackground = document.getElementById('previewBackground');
  const previewContent = document.getElementById('previewContent');

  let currentChapterId = null;
  let currentNodeId = null;

  // 全局预览 BGM 音频
  let previewBgmAudio = null;

  // 监听背景图片和 BGM 上传
  if (backgroundFileInput) {
    backgroundFileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (ev) => {
          const chapter = getCurrentChapter();
          const node = chapter ? chapter.nodes.find(n => n.id === currentNodeId) : null;
          if (node) {
            node.background = ev.target.result;
          }
        };
        reader.readAsDataURL(file);
      }
    });
  }
  if (bgmFileInput) {
    bgmFileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (ev) => {
          const chapter = getCurrentChapter();
          const node = chapter ? chapter.nodes.find(n => n.id === currentNodeId) : null;
          if (node) {
            node.bgm = ev.target.result;
          }
        };
        reader.readAsDataURL(file);
      }
    });
  }

  // 章节开头背景上传
  if (chapterIntroBgInput) {
    chapterIntroBgInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (ev) => {
          const chapter = getCurrentChapter();
          if (chapter) {
            if (!chapter.intro) chapter.intro = {};
            chapter.intro.background = ev.target.result;
          }
        };
        reader.readAsDataURL(file);
      }
    });
  }
  // 章节开头 BGM 上传
  if (chapterIntroBgmInput) {
    chapterIntroBgmInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (ev) => {
          const chapter = getCurrentChapter();
          if (chapter) {
            if (!chapter.intro) chapter.intro = {};
            chapter.intro.bgm = ev.target.result;
          }
        };
        reader.readAsDataURL(file);
      }
    });
  }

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
      // 角色名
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
      // 描述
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
      // 立绘列表容器
      const spritesContainer = document.createElement('div');
      spritesContainer.className = 'sprites-container';
      // 标题
      const spritesTitle = document.createElement('h4');
      spritesTitle.textContent = '立绘状态';
      spritesContainer.appendChild(spritesTitle);
      // 确保 sprites 数组存在
      if (!char.sprites) char.sprites = [];
      char.sprites.forEach((spr, sIdx) => {
        const sprItem = document.createElement('div');
        sprItem.className = 'sprite-item';
        // 状态标签输入
        const labelInput = document.createElement('input');
        labelInput.type = 'text';
        labelInput.placeholder = '状态名，例如 待机';
        labelInput.value = spr.label || '';
        labelInput.onchange = () => {
          spr.label = labelInput.value;
        };
        sprItem.appendChild(labelInput);
        // 文件上传
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'image/*';
        fileInput.onchange = (e) => {
          const file = e.target.files[0];
          if (file) {
            const reader = new FileReader();
            reader.onload = (ev) => {
              spr.data = ev.target.result;
            };
            reader.readAsDataURL(file);
          }
        };
        sprItem.appendChild(fileInput);
        // 如果已有数据，显示提示
        if (spr.data) {
          const preview = document.createElement('span');
          preview.textContent = '已上传';
          preview.style.marginLeft = '0.5rem';
          sprItem.appendChild(preview);
        }
        // 删除此立绘
        const removeSprBtn = document.createElement('button');
        removeSprBtn.className = 'remove-btn';
        removeSprBtn.type = 'button';
        removeSprBtn.textContent = '删除立绘';
        removeSprBtn.onclick = () => {
          char.sprites.splice(sIdx, 1);
          renderCharacterLibrary();
        };
        sprItem.appendChild(removeSprBtn);
        spritesContainer.appendChild(sprItem);
      });
      // 添加立绘按钮
      const addSpriteBtn = document.createElement('button');
      addSpriteBtn.type = 'button';
      addSpriteBtn.textContent = '添加立绘';
      addSpriteBtn.onclick = () => {
        char.sprites.push({ label: '', data: '' });
        renderCharacterLibrary();
      };
      spritesContainer.appendChild(addSpriteBtn);
      item.appendChild(spritesContainer);
      // 删除角色按钮
      const removeBtn = document.createElement('button');
      removeBtn.className = 'remove-btn';
      removeBtn.type = 'button';
      removeBtn.textContent = '删除角色';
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
    project.characterLibrary.push({ name: '', description: '', sprites: [] });
    renderCharacterLibrary();
  }

  // Utility to create unique IDs
  function createNodeId() {
    return 'node_' + Math.random().toString(36).substr(2, 9);
  }

  // Create a unique chapter ID
  function createChapterId() {
    return 'chapter_' + Math.random().toString(36).substr(2, 9);
  }

  /**
   * 获取当前选中的章节对象。
   * @returns {Object|null}
   */
  function getCurrentChapter() {
    return project.chapters.find(ch => ch.id === currentChapterId) || null;
  }

  /**
   * 在所有章节中查找指定 ID 的节点。
   * @param {string} nodeId
   * @returns {Object|null}
   */
  function findNodeById(nodeId) {
    for (const ch of project.chapters) {
      const found = ch.nodes.find(n => n.id === nodeId);
      if (found) return found;
    }
    return null;
  }

  // ------------------ Project and UI Helpers ------------------

  function updateNodeList() {
    // 更新流程图
    renderFlowchart();
  }

  // ------------------ Chapter handling ------------------

  /**
   * 新增一个章节，并自动选中。
   */
  function addChapter() {
    const id = createChapterId();
    const newChapterIndex = project.chapters.length + 1;
    const newChapter = {
      id,
      title: `章节 ${newChapterIndex}`,
      intro: {
        title: '',
        description: '',
        background: '',
        bgm: '',
      },
      nodes: [],
      startNodeId: null,
    };
    project.chapters.push(newChapter);
    // 如果这是第一个章节，则设置为项目起始章节
    if (!project.startChapterId) {
      project.startChapterId = id;
    }
    renderChapterList();
    selectChapter(id);
  }

  /**
   * 渲染章节列表按钮。
   */
  function renderChapterList() {
    if (!chapterListEl) return;
    chapterListEl.innerHTML = '';
    project.chapters.forEach(ch => {
      const btn = document.createElement('button');
      btn.textContent = ch.title || ch.id;
      btn.className = ch.id === currentChapterId ? 'selected' : '';
      btn.onclick = () => {
        selectChapter(ch.id);
      };
      chapterListEl.appendChild(btn);
    });
  }

  /**
   * 选择一个章节进行编辑。
   * @param {string} chapterId 章节 ID
   */
  function selectChapter(chapterId) {
    const chapter = project.chapters.find(c => c.id === chapterId);
    if (!chapter) return;
    currentChapterId = chapterId;
    currentNodeId = null;
    // 更新章节列表高亮
    renderChapterList();
    // 显示章节编辑器并隐藏节点编辑器
    chapterEditorEl.classList.remove('hidden');
    editorContentEl.classList.add('hidden');
    // 设置编辑标题
    editorTitleEl.textContent = `正在编辑 ${chapter.title || chapter.id}`;
    // 填充章节编辑器字段
    renderChapterEditor();
    // 更新流程图显示当前章节节点
    updateNodeList();
  }

  /**
   * 根据当前章节数据填充章节编辑器字段。
   */
  function renderChapterEditor() {
    const chapter = getCurrentChapter();
    if (!chapter) return;
    chapterTitleInput.value = chapter.title || '';
    chapterIntroTitleInput.value = chapter.intro?.title || '';
    chapterIntroDescInput.value = chapter.intro?.description || '';
    // 文件输入不能直接设置值，如果需要预览可添加预览元素
  }

  /**
   * 保存当前章节的设置。
   */
  function saveCurrentChapter() {
    const chapter = getCurrentChapter();
    if (!chapter) return;
    chapter.title = chapterTitleInput.value.trim() || chapter.id;
    if (!chapter.intro) chapter.intro = {};
    chapter.intro.title = chapterIntroTitleInput.value.trim();
    chapter.intro.description = chapterIntroDescInput.value.trim();
    // 章节 intro 背景和 BGM 在文件选择事件中已更新
    renderChapterList();
    alert('章节已保存。');
  }

  /**
   * 从某个章节开始预览，包括章节开头画面。
   * @param {string} chapterId
   */
  function previewChapter(chapterId) {
    const chapter = project.chapters.find(c => c.id === chapterId);
    if (!chapter) return;
    // 如果没有起始节点，提示
    if (!chapter.startNodeId) {
      alert('该章节中还没有任何节点。');
      return;
    }
    // 显示预览遮罩
    previewOverlay.classList.remove('hidden');
    // 清空角色显示
    const previewCharsEl = document.getElementById('previewCharacters');
    if (previewCharsEl) previewCharsEl.innerHTML = '';
    // 停止当前 BGM
    if (previewBgmAudio) {
      try { previewBgmAudio.pause(); } catch (err) {}
      previewBgmAudio = null;
    }
    // 显示章节 intro 背景
    if (chapter.intro && chapter.intro.background) {
      previewBackground.style.backgroundImage = `url('${chapter.intro.background}')`;
    } else {
      previewBackground.style.backgroundImage = 'none';
    }
    // 播放章节 intro BGM
    if (chapter.intro && chapter.intro.bgm) {
      previewBgmAudio = new Audio(chapter.intro.bgm);
      previewBgmAudio.loop = true;
      previewBgmAudio.play();
    }
    // 显示 intro 文本
    previewContent.innerHTML = '';
    const introWrapper = document.createElement('div');
    introWrapper.style.textAlign = 'center';
    introWrapper.style.marginTop = '30vh';
    if (chapter.intro && chapter.intro.title) {
      const titleEl = document.createElement('h2');
      titleEl.textContent = chapter.intro.title;
      introWrapper.appendChild(titleEl);
    }
    if (chapter.intro && chapter.intro.description) {
      const descEl = document.createElement('p');
      descEl.textContent = chapter.intro.description;
      introWrapper.appendChild(descEl);
    }
    const proceedHint = document.createElement('p');
    proceedHint.textContent = '点击继续';
    proceedHint.style.opacity = '0.7';
    proceedHint.style.fontSize = '0.9rem';
    introWrapper.appendChild(proceedHint);
    previewContent.appendChild(introWrapper);
    // 点击 intro 跳转到章节起始节点
    previewContent.onclick = () => {
      previewContent.onclick = null;
      // 播放节点时，intro BGM 会在 showPreview 中处理
      showPreview(chapter.startNodeId);
    };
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
    const chapter = getCurrentChapter();
    const nodeList = chapter ? chapter.nodes : [];
    nodeList.forEach(node => {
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
    // 仅在当前章节的节点之间绘制连线
    const chapter = getCurrentChapter();
    const nodeList = chapter ? chapter.nodes : [];
    nodeList.forEach(node => {
      if (!node.options) return;
      node.options.forEach(opt => {
        // 目标节点只能是当前章节中的节点
        const target = nodeList.find(n => n.id === opt.next);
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
          const chapter = getCurrentChapter();
          const nodeList = chapter ? chapter.nodes : [];
          const targetNode = nodeList.find(n => n.id === targetId);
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
    const chapter = getCurrentChapter();
    const node = chapter ? chapter.nodes.find(n => n.id === id) : null;
    if (!node) return;
    currentNodeId = id;
    // Highlight selection
    updateNodeList();
    // Populate editor
    editorTitleEl.textContent = `正在编辑 ${node.title || id}`;
    // 显示节点编辑器，隐藏章节编辑器
    editorContentEl.classList.remove('hidden');
    chapterEditorEl.classList.add('hidden');
    nodeTitleInput.value = node.title || '';
    // 文件输入无法直接设置 value，如果需要显示预览可另行实现
    // Render dialogues and options.  We no longer use per-node character lists,
    // so avoid calling renderCharacterList (it was removed).  If called,
    // it would throw and prevent the dialogue and options from updating when
    // switching nodes, leading to stale UI such as Node2 showing Node1's
    // dialogues.  See https://github.com/ for details.
    renderDialogueList();
    renderOptionsList();
  }

  function addNode() {
    const chapter = getCurrentChapter();
    if (!chapter) {
      alert('请先创建并选择一个章节。');
      return;
    }
    const id = createNodeId();
    const newNode = {
      id,
      title: `节点 ${chapter.nodes.length + 1}`,
      background: '',
      bgm: '',
      dialogues: [],
      options: [],
      x: 50 + chapter.nodes.length * 150,
      y: 50,
    };
    chapter.nodes.push(newNode);
    // 如果该章节还没有起始节点，则设为起始节点
    if (!chapter.startNodeId) {
      chapter.startNodeId = id;
    }
    updateNodeList();
    selectNode(id);
  }

  function deleteNode() {
    if (!currentNodeId) return;
    const chapter = getCurrentChapter();
    const nodes = chapter ? chapter.nodes : [];
    const idx = nodes.findIndex(n => n.id === currentNodeId);
    if (idx === -1) return;
    if (!confirm('确定删除该节点？')) return;
    nodes.splice(idx, 1);
    // Remove options referencing this node within the chapter
    nodes.forEach(n => {
      n.options = n.options.filter(opt => opt.next !== currentNodeId);
    });
    if (chapter && chapter.startNodeId === currentNodeId) {
      chapter.startNodeId = nodes.length ? nodes[0].id : null;
    }
    currentNodeId = null;
    updateNodeList();
    editorContentEl.classList.add('hidden');
    editorTitleEl.textContent = '请选择一个节点进行编辑';
  }

  function saveCurrentNode() {
    if (!currentNodeId) return;
    const chapter = getCurrentChapter();
    const node = chapter ? chapter.nodes.find(n => n.id === currentNodeId) : null;
    if (!node) return;
    node.title = nodeTitleInput.value.trim() || node.id;
    // node.background 和 node.bgm 在文件选择事件中已更新
    // 保存标题
    node.dialogues = collectDialogues();
    node.options = collectOptions();
    updateNodeList();
    alert('节点已保存。');
  }

  // ------------------ 已废弃单节点角色处理 ------------------
  // 角色列表相关函数已废弃，因为现在使用全局角色库和对话选择来控制角色出场。

  // ------------------ Dialogue handling ------------------

  function renderDialogueList() {
    Array.from(dialogueListEl.querySelectorAll('.dialogue-item')).forEach(el => el.remove());
    const chapter = getCurrentChapter();
    const node = chapter ? chapter.nodes.find(n => n.id === currentNodeId) : null;
    if (!node) return;
    node.dialogues.forEach((dlg, index) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'dialogue-item';
      // 角色选择
      const charSelect = document.createElement('select');
      const defaultOption = document.createElement('option');
      defaultOption.value = '';
      defaultOption.textContent = '[旁白]';
      charSelect.appendChild(defaultOption);
      project.characterLibrary.forEach(ch => {
        const opt = document.createElement('option');
        opt.value = ch.name;
        opt.textContent = ch.name;
        charSelect.appendChild(opt);
      });
      charSelect.value = dlg.character || '';
      wrapper.appendChild(charSelect);

      // 立绘选择（根据所选角色动态变化）
      const spriteSelect = document.createElement('select');
      function updateSpriteOptions() {
        spriteSelect.innerHTML = '';
        const selectedName = charSelect.value;
        const charObj = project.characterLibrary.find(c => c.name === selectedName);
        if (charObj && charObj.sprites && charObj.sprites.length > 0) {
          charObj.sprites.forEach(spr => {
            const opt = document.createElement('option');
            opt.value = spr.label;
            opt.textContent = spr.label;
            spriteSelect.appendChild(opt);
          });
          // 如果当前 dlg.sprite 不在列表中，则重置
          const labels = charObj.sprites.map(s => s.label);
          if (!labels.includes(dlg.sprite)) {
            dlg.sprite = charObj.sprites[0].label;
          }
        } else {
          const emptyOpt = document.createElement('option');
          emptyOpt.value = '';
          emptyOpt.textContent = '无立绘';
          spriteSelect.appendChild(emptyOpt);
          dlg.sprite = '';
        }
        spriteSelect.value = dlg.sprite || '';
      }
      // 初始化 sprite options
      updateSpriteOptions();
      wrapper.appendChild(spriteSelect);

      // 对话文本输入
      const textInput = document.createElement('input');
      textInput.type = 'text';
      textInput.placeholder = '对话文本';
      textInput.value = dlg.text;
      wrapper.appendChild(textInput);

      // 语音上传
      const audioInput = document.createElement('input');
      audioInput.type = 'file';
      audioInput.accept = 'audio/*';
      audioInput.onchange = (ev) => {
        const file = ev.target.files[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = (evt) => {
            dlg.audio = evt.target.result;
          };
          reader.readAsDataURL(file);
        }
      };
      wrapper.appendChild(audioInput);

      // 设置初始绑定
      charSelect.onchange = () => {
        dlg.character = charSelect.value;
        updateSpriteOptions();
      };
      spriteSelect.onchange = () => {
        dlg.sprite = spriteSelect.value;
      };
      textInput.onchange = () => {
        dlg.text = textInput.value;
      };

      // 删除按钮
      const removeBtn = document.createElement('button');
      removeBtn.className = 'remove-btn';
      removeBtn.textContent = '删除';
      removeBtn.type = 'button';
      removeBtn.onclick = () => {
        node.dialogues.splice(index, 1);
        renderDialogueList();
      };
      wrapper.appendChild(removeBtn);
      dialogueListEl.insertBefore(wrapper, addDialogueBtn);
    });
  }

  function addDialogue() {
    const chapter = getCurrentChapter();
    const node = chapter ? chapter.nodes.find(n => n.id === currentNodeId) : null;
    if (!node) return;
    node.dialogues.push({ character: '', sprite: '', text: '', audio: '' });
    renderDialogueList();
  }

  function collectDialogues() {
    const chapter = getCurrentChapter();
    const node = chapter ? chapter.nodes.find(n => n.id === currentNodeId) : null;
    return node ? node.dialogues.map(d => ({ character: d.character, sprite: d.sprite, text: d.text, audio: d.audio })) : [];
  }

  // ------------------ Options handling ------------------

  function updateOptionTargetSelect(selectEl, currentVal) {
    // Clear and repopulate options
    selectEl.innerHTML = '';
    const chapter = getCurrentChapter();
    const nodeList = chapter ? chapter.nodes : [];
    nodeList.forEach(n => {
      const optEl = document.createElement('option');
      optEl.value = n.id;
      optEl.textContent = n.title || n.id;
      selectEl.appendChild(optEl);
    });
    if (currentVal) {
      selectEl.value = currentVal;
    }
  }

  function renderOptionsList() {
    Array.from(optionsListEl.querySelectorAll('.option-item')).forEach(el => el.remove());
    const chapter = getCurrentChapter();
    const node = chapter ? chapter.nodes.find(n => n.id === currentNodeId) : null;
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
    const chapter = getCurrentChapter();
    const node = chapter ? chapter.nodes.find(n => n.id === currentNodeId) : null;
    if (!node) return;
    // Set default next target to first node
    const defaultNext = (chapter && chapter.nodes.length) ? chapter.nodes[0].id : '';
    node.options.push({ text: '', next: defaultNext });
    renderOptionsList();
  }

  function collectOptions() {
    const chapter = getCurrentChapter();
    const node = chapter ? chapter.nodes.find(n => n.id === currentNodeId) : null;
    return node ? node.options.map(opt => ({ text: opt.text, next: opt.next })) : [];
  }

  // ------------------ Preview functionality ------------------

  function showPreview(nodeId) {
    const node = findNodeById(nodeId);
    if (!node) {
      alert('未找到节点。');
      return;
    }
    // Setup preview overlay
    previewOverlay.classList.remove('hidden');
    previewBackground.style.backgroundImage = node.background ? `url('${node.background}')` : 'none';
    // 停止之前的 BGM
    if (previewBgmAudio) {
      try { previewBgmAudio.pause(); } catch (err) {}
      previewBgmAudio = null;
    }
    // 播放本节点 BGM
    if (node.bgm) {
      previewBgmAudio = new Audio(node.bgm);
      previewBgmAudio.loop = true;
      previewBgmAudio.play();
    }

    // 动态角色显示：最多两人同时在屏幕上。新角色出现时顶掉最久未说话的角色。
    const previewCharsEl = document.getElementById('previewCharacters');
    // 两个站位：left 和 right
    const charSlots = { left: null, right: null };
    const lastActive = {};
    const currentSprites = {};
    function assignCharacter(ch) {
      // 如果已经占用某个位置，则不替换
      if (charSlots.left === ch || charSlots.right === ch) return;
      // 如果有空位，直接放入
      if (charSlots.left === null) {
        charSlots.left = ch;
        return;
      }
      if (charSlots.right === null) {
        charSlots.right = ch;
        return;
      }
      // 没有空位，淘汰最久未说话的角色
      const leftLast = lastActive[charSlots.left] ?? -1;
      const rightLast = lastActive[charSlots.right] ?? -1;
      if (leftLast <= rightLast) {
        delete lastActive[charSlots.left];
        charSlots.left = ch;
      } else {
        delete lastActive[charSlots.right];
        charSlots.right = ch;
      }
    }
    function updateCharacterDisplay(activeChar) {
      previewCharsEl.innerHTML = '';
      ['left', 'right'].forEach(pos => {
        const chName = charSlots[pos];
        const img = document.createElement('img');
        if (chName) {
          // 获取角色对象
          const charObj = project.characterLibrary.find(c => c.name === chName);
          let spriteData = null;
          const sprLabel = currentSprites[chName];
          if (charObj && sprLabel) {
            const sprObj = charObj.sprites.find(s => s.label === sprLabel);
            if (sprObj && sprObj.data) spriteData = sprObj.data;
          }
          if (spriteData) img.src = spriteData;
          if (activeChar && activeChar === chName) {
            img.classList.remove('inactive');
          } else {
            img.classList.add('inactive');
          }
        } else {
          img.src = '';
        }
        previewCharsEl.appendChild(img);
      });
    }
    // 对话索引
    let dialogueIndex = 0;
    function displayNextDialogue() {
      previewContent.innerHTML = '';
      if (dialogueIndex < node.dialogues.length) {
        const dlg = node.dialogues[dialogueIndex];
        if (dlg.character) {
          assignCharacter(dlg.character);
          currentSprites[dlg.character] = dlg.sprite;
          lastActive[dlg.character] = dialogueIndex;
        }
        updateCharacterDisplay(dlg.character);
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
        previewContent.appendChild(textWrapper);
        if (dlg.audio) {
          try {
            const voiceAudio = new Audio(dlg.audio);
            voiceAudio.play();
          } catch (err) {}
        }
        previewContent.onclick = () => {
          dialogueIndex++;
          displayNextDialogue();
        };
      } else {
        // 显示选项，不突出任何角色
        updateCharacterDisplay(null);
        previewContent.onclick = null;
        renderChoices();
      }
    }
    function renderChoices() {
      previewContent.innerHTML = '';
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
    displayNextDialogue();
  }

  function hidePreview() {
    previewOverlay.classList.add('hidden');
    previewContent.innerHTML = '';
    previewBackground.style.backgroundImage = 'none';
    // 停止 BGM
    if (previewBgmAudio) {
      try { previewBgmAudio.pause(); } catch (err) {}
      previewBgmAudio = null;
    }
  }

  // ------------------ Export functionality ------------------

  function exportProject() {
    const dataStr = JSON.stringify(project, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    // 将文件保存到项目目录下，方便统一管理
    a.download = 'projects/galgame_project.json';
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
    // Ensure there is at least one chapter with a starting node
    const firstChapter = project.chapters.find(ch => ch.startNodeId);
    if (!firstChapter) {
      alert('项目中至少需要一个章节且章节中有一个节点才能导出。');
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
    /* 角色立绘区域：左右站位 */
    #gameCharacters { position: absolute; bottom: 20%; left: 0; width: 100%; display: flex; justify-content: space-between; padding: 0 5%; pointer-events: none; }
    #gameCharacters img { max-height: 70vh; object-fit: contain; transition: opacity 0.3s; }
    #gameCharacters img.inactive { opacity: 0.4; filter: grayscale(50%); }
    /* 对话框：居中偏下显示 */
    #gameContent { position: absolute; bottom: 0; left: 50%; transform: translateX(-50%); width: 90%; padding: 1rem; margin-bottom: 1rem; background: rgba(0, 0, 0, 0.6); border-radius: 8px; box-sizing: border-box; }
    .dialogue-text { font-size: 1.2rem; margin-bottom: 1rem; }
    .character-name { font-weight: bold; margin-right: 0.5rem; color: #ffeb3b; }
    .choice-buttons button { margin-right: 0.5rem; margin-top: 0.5rem; padding: 0.5rem 1rem; background: #f5a623; color: #fff; border: none; border-radius: 4px; cursor: pointer; }
    .choice-buttons button:hover { background: #f57c00; }
  </style>
</head>
  <body>
  <div id="gameBackground"></div>
  <div id="gameCharacters"></div>
  <div id="gameContent"></div>
  <script>
    const project = ${JSON.stringify(projectData, null, 2)};
    let currentChapterId = project.startChapterId;
    let currentNodeId = null;
    const backgroundEl = document.getElementById('gameBackground');
    const contentEl = document.getElementById('gameContent');
    const charsEl = document.getElementById('gameCharacters');
    let bgmAudio = null;

    /**
     * 根据 nodeId 在所有章节中查找节点。
     */
    function findNodeById(nodeId) {
      for (const ch of project.chapters) {
        const found = ch.nodes.find(n => n.id === nodeId);
        if (found) return found;
      }
      return null;
    }
    /**
     * 显示某章节的开头画面，然后进入其起始节点。
     */
    function startChapter(chapterId) {
      const chapter = project.chapters.find(c => c.id === chapterId);
      if (!chapter) return;
      currentChapterId = chapterId;
      currentNodeId = null;
      // 设置背景为章节开头背景
      backgroundEl.style.backgroundImage = chapter.intro && chapter.intro.background ? 'url(' + chapter.intro.background + ')' : 'none';
      // 停止之前的 BGM
      if (bgmAudio) {
        try { bgmAudio.pause(); } catch (err) {}
        bgmAudio = null;
      }
      // 播放章节开头 BGM
      if (chapter.intro && chapter.intro.bgm) {
        bgmAudio = new Audio(chapter.intro.bgm);
        bgmAudio.loop = true;
        bgmAudio.play();
      }
      // 显示 intro 文本
      contentEl.innerHTML = '';
      const introWrapper = document.createElement('div');
      introWrapper.style.textAlign = 'center';
      introWrapper.style.marginTop = '30vh';
      if (chapter.intro && chapter.intro.title) {
        const titleEl = document.createElement('h2');
        titleEl.textContent = chapter.intro.title;
        introWrapper.appendChild(titleEl);
      }
      if (chapter.intro && chapter.intro.description) {
        const descEl = document.createElement('p');
        descEl.textContent = chapter.intro.description;
        introWrapper.appendChild(descEl);
      }
      const hint = document.createElement('p');
      hint.textContent = '点击继续';
      hint.style.opacity = '0.7';
      hint.style.fontSize = '0.9rem';
      introWrapper.appendChild(hint);
      contentEl.appendChild(introWrapper);
      // 点击后进入章节起始节点
      contentEl.onclick = () => {
        contentEl.onclick = null;
        showNode(chapter.startNodeId);
      };
    }
    /**
     * 显示指定节点。
     */
    function showNode(nodeId) {
      const node = findNodeById(nodeId);
      if (!node) return;
      currentNodeId = nodeId;
      // 更新背景
      backgroundEl.style.backgroundImage = node.background ? 'url(' + node.background + ')' : 'none';
      // 停止之前的 BGM
      if (bgmAudio) {
        try { bgmAudio.pause(); } catch (err) {}
        bgmAudio = null;
      }
      // 播放新的 BGM
      if (node.bgm) {
        bgmAudio = new Audio(node.bgm);
        bgmAudio.loop = true;
        bgmAudio.play();
      }
      // 动态角色显示逻辑
      const charSlots = { left: null, right: null };
      const lastActive = {};
      const currentSprites = {};
      function assignCharacter(ch) {
        if (charSlots.left === ch || charSlots.right === ch) return;
        if (charSlots.left === null) {
          charSlots.left = ch;
          return;
        }
        if (charSlots.right === null) {
          charSlots.right = ch;
          return;
        }
        const leftLast = lastActive[charSlots.left] ?? -1;
        const rightLast = lastActive[charSlots.right] ?? -1;
        if (leftLast <= rightLast) {
          delete lastActive[charSlots.left];
          charSlots.left = ch;
        } else {
          delete lastActive[charSlots.right];
          charSlots.right = ch;
        }
      }
      function updateCharacters(activeChar) {
        charsEl.innerHTML = '';
        ['left','right'].forEach(pos => {
          const chName = charSlots[pos];
          const img = document.createElement('img');
          if (chName) {
            const charObj = project.characterLibrary.find(c => c.name === chName);
            let spriteData = null;
            const sprLabel = currentSprites[chName];
            if (charObj && sprLabel) {
              const sprObj = charObj.sprites.find(s => s.label === sprLabel);
              if (sprObj && sprObj.data) spriteData = sprObj.data;
            }
            if (spriteData) img.src = spriteData;
            if (activeChar && activeChar === chName) {
              img.classList.remove('inactive');
            } else {
              img.classList.add('inactive');
            }
          } else {
            img.src = '';
          }
          charsEl.appendChild(img);
        });
      }
      let dialogueIndex = 0;
      function displayNext() {
        contentEl.innerHTML = '';
        if (dialogueIndex < (node.dialogues ? node.dialogues.length : 0)) {
          const dlg = node.dialogues[dialogueIndex];
          if (dlg.character) {
            assignCharacter(dlg.character);
            currentSprites[dlg.character] = dlg.sprite;
            lastActive[dlg.character] = dialogueIndex;
          }
          updateCharacters(dlg.character);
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
          if (dlg.audio) {
            try { new Audio(dlg.audio).play(); } catch (err) {}
          }
          contentEl.onclick = () => {
            dialogueIndex++;
            displayNext();
          };
        } else {
          updateCharacters(null);
          contentEl.onclick = null;
          if (!node.options || node.options.length === 0) {
            const endMsg = document.createElement('div');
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
    // 开始游戏：从项目起始章节开始
    startChapter(project.startChapterId);
  </script>
</body>
</html>`;
    const htmlContent = gameTemplate(project);
    const blob = new Blob([htmlContent], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    // 默认保存到项目目录下
    a.download = 'projects/galgame_game.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ------------------ Event bindings ------------------

  addNodeBtn.addEventListener('click', addNode);
  exportProjectBtn.addEventListener('click', exportProject);
  startPreviewBtn.addEventListener('click', () => {
    if (!project.startChapterId) {
      alert('还没有任何章节。');
    } else {
      previewChapter(project.startChapterId);
    }
  });
  exportGameBtn.addEventListener('click', exportGameHtml);
  // addCharacterBtn.addEventListener('click', addCharacter); // 单节点角色功能已废弃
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

  /**
   * 保存当前工程为 JSON 文件。用户可以选择保存路径，建议保存到 projects 目录中。
   */
  function saveProject() {
    const name = prompt('请输入工程名称', 'my_project');
    if (!name) return;
    const dataStr = JSON.stringify(project, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    // 前缀 projects/ 只是建议路径，浏览器会在下载目录下创建相应文件夹
    a.download = 'projects/' + name + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /**
   * 处理导入工程文件。
   */
  function importProjectFromFile() {
    const file = importProjectFile.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        // 重置 project
        project.chapters = data.chapters || [];
        project.startChapterId = data.startChapterId || (project.chapters[0] ? project.chapters[0].id : null);
        project.characterLibrary = data.characterLibrary || [];
        currentChapterId = null;
        currentNodeId = null;
        // 渲染章节列表并选中起始章节
        renderChapterList();
        if (project.startChapterId) {
          selectChapter(project.startChapterId);
        } else {
          // 没有章节，隐藏编辑器
          chapterEditorEl.classList.add('hidden');
          editorContentEl.classList.add('hidden');
          editorTitleEl.textContent = '请新增章节';
        }
        alert('工程已导入成功');
      } catch (err) {
        alert('导入失败：文件格式不正确');
      }
    };
    reader.readAsText(file);
  }


  // 角色库事件绑定
  manageCharactersBtn.addEventListener('click', openCharacterLibrary);
  addLibraryCharBtn.addEventListener('click', addLibraryCharacter);
  saveLibraryBtn.addEventListener('click', closeCharacterLibrary);

  // 章节事件绑定
  if (addChapterBtn) addChapterBtn.addEventListener('click', addChapter);
  if (saveChapterBtn) saveChapterBtn.addEventListener('click', saveCurrentChapter);
  if (previewChapterBtn) previewChapterBtn.addEventListener('click', () => {
    if (currentChapterId) previewChapter(currentChapterId);
  });

  // 保存/导入工程事件绑定
  if (saveProjectBtn) {
    saveProjectBtn.addEventListener('click', saveProject);
  }
  if (importProjectBtn) {
    importProjectBtn.addEventListener('click', () => {
      if (importProjectFile) {
        importProjectFile.click();
      }
    });
  }
  if (importProjectFile) {
    importProjectFile.addEventListener('change', importProjectFromFile);
  }

  // Initialize with an empty node for demonstration
  // 初始化：如果没有任何章节，则添加一个默认章节
  if (project.chapters.length === 0) {
    addChapter();
  }
})();