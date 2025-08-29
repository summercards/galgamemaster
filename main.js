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
    // 游戏菜单设置（开场界面）
    menu: {
      title: '',
      description: '',
      background: '',
      bgm: '',
    },
    // 游戏分辨率设置，默认值为 1280x720
    resolution: {
      width: 1280,
      height: 720,
    },
    // 项目存储目录名，用于导出工程时创建文件夹
    directory: '',
    // 子目录分类，用于存放不同类型的媒体
    folders: {
      images: 'images',
      videos: 'videos',
      bgm: 'bgm',
      scripts: 'scripts',
      others: 'others'
    }
  };


  // 当前工程名称，从 URL 查询参数中解析并用于加载/保存本地项目
  let currentProjectName = null;
  // 标记是否从本地存储加载了项目，影响初始化逻辑
  let loadedFromStorage = false;

  /**
   * ==== IndexedDB 支持 ====
   *
   * 为了解决 localStorage 存储大小限制导致的大工程保存失败问题，引入
   * IndexedDB 数据库。数据库名称为 `galgameDB`，其中包含一个对象
   * 仓库 `projects`，使用项目名称作为主键。保存工程时会将完整的
   * 工程数据写入 IndexedDB，读取工程时优先从 IndexedDB 获取。
   * 如果 IndexedDB 不可用或读取失败，则退回到 localStorage。
   */
  let db = null;
  function initDatabase() {
    return new Promise((resolve, reject) => {
      if (db) return resolve(db);
      const request = indexedDB.open('galgameDB', 1);
      request.onupgradeneeded = (event) => {
        const database = event.target.result;
        if (!database.objectStoreNames.contains('projects')) {
          database.createObjectStore('projects', { keyPath: 'name' });
        }
      };
      request.onsuccess = () => {
        db = request.result;
        resolve(db);
      };
      request.onerror = (e) => {
        console.error('IndexedDB 打开失败', e);
        reject(e);
      };
    });
  }

  function saveProjectToDB(name, data) {
    return initDatabase().then(() => {
      return new Promise((resolve, reject) => {
        const tx = db.transaction('projects', 'readwrite');
        const store = tx.objectStore('projects');
        store.put({ name, data });
        tx.oncomplete = () => resolve();
        tx.onerror = (e) => {
          console.error('IndexedDB 保存失败', e);
          reject(e);
        };
      });
    });
  }

  function loadProjectFromDB(name) {
    return initDatabase().then(() => {
      return new Promise((resolve, reject) => {
        const tx = db.transaction('projects', 'readonly');
        const store = tx.objectStore('projects');
        const req = store.get(name);
        req.onsuccess = (event) => {
          const result = event.target.result;
          if (result) resolve(result.data);
          else resolve(null);
        };
        req.onerror = (e) => {
          console.error('IndexedDB 读取失败', e);
          reject(e);
        };
      });
    });
  }

  function deleteProjectFromDB(name) {
    return initDatabase().then(() => {
      return new Promise((resolve, reject) => {
        const tx = db.transaction('projects', 'readwrite');
        const store = tx.objectStore('projects');
        const req = store.delete(name);
        req.onsuccess = () => resolve();
        req.onerror = (e) => {
          console.error('IndexedDB 删除失败', e);
          reject(e);
        };
      });
    });
  }

  // 解析 URL 参数以确定要加载的项目
  (() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const nameParam = params.get('project');
      if (nameParam) {
        currentProjectName = decodeURIComponent(nameParam);
        // 更新标题为工程名
        const titleEl = document.getElementById('projectTitle');
        if (titleEl && currentProjectName) {
          titleEl.textContent = currentProjectName;
        }
        // 更新浏览器标签标题
        try {
          document.title = currentProjectName + ' - 视觉小说编辑器';
        } catch (e) {
          // ignore
        }
        const savedStr = localStorage.getItem('project_' + currentProjectName);
        if (savedStr) {
          try {
            const data = JSON.parse(savedStr);
            // 将存储的数据复制到当前项目
            project.chapters = Array.isArray(data.chapters) ? data.chapters : [];
            project.startChapterId = data.startChapterId || (project.chapters[0] ? project.chapters[0].id : null);
            project.characterLibrary = Array.isArray(data.characterLibrary) ? data.characterLibrary : [];
            project.menu = data.menu || { title: '', description: '', background: '', bgm: '' };
            if (data.resolution && typeof data.resolution.width === 'number' && typeof data.resolution.height === 'number') {
              project.resolution = { width: data.resolution.width, height: data.resolution.height };
            } else {
              project.resolution = { width: 1280, height: 720 };
            }
            // 加载目录和分类信息（如果存在）
            if (data.directory) {
              project.directory = data.directory;
            }
            if (data.folders) {
              project.folders = Object.assign({}, project.folders, data.folders);
            }
            loadedFromStorage = true;
            // 根据菜单背景更新封面显示
            updateProjectCover();
          } catch (err) {
            console.error('解析本地项目失败', err);
          }
        }
      }
    } catch (err) {
      console.error('解析 URL 参数失败:', err);
    }
  })();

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
  // 新的角色库面板元素：左侧列表和右侧详情
  const characterListPanel = document.getElementById('characterListPanel');
  const characterDetailsPanel = document.getElementById('characterDetailsPanel');
  const addLibraryCharBtn = document.getElementById('addLibraryCharBtn');
  const saveLibraryBtn = document.getElementById('saveLibraryBtn');

  // 新增：角色库关闭按钮
  const closeLibraryBtn = document.getElementById('closeLibraryBtn');

  // 新增：过场动画相关输入控件
  const cutsceneCheckbox = document.getElementById('cutsceneCheckbox');
  const cutsceneDurationInput = document.getElementById('cutsceneDurationInput');
  const backgroundLoopCheckbox = document.getElementById('backgroundLoopCheckbox');
  const cutsceneSettingsEl = document.getElementById('cutsceneSettings');

  const editorTitleEl = document.getElementById('editorTitle');
  const editorContentEl = document.getElementById('editorContent');
  const nodeTitleInput = document.getElementById('nodeTitle');
  // 文件输入：背景图片与 BGM
  const backgroundFileInput = document.getElementById('backgroundFile');
  const bgmFileInput = document.getElementById('bgmFile');

  // 显示已上传文件名的标签
  const backgroundFileLabel = document.getElementById('backgroundFileLabel');
  const bgmFileLabel = document.getElementById('bgmFileLabel');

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
  // 查看当前工程目录按钮
  const openProjectDirBtn = document.getElementById('openProjectDirBtn');

  // 章节相关元素
  const addChapterBtn = document.getElementById('addChapterBtn');
  const chapterListEl = document.getElementById('chapterList');
  const chapterEditorEl = document.getElementById('chapterEditor');
  const chapterTitleInput = document.getElementById('chapterTitle');
  // 章节简介输入框，用于编辑章节的描述
  const chapterDescInput = document.getElementById('chapterDescInput');
  // 章节开头相关输入已弃用，章节不再有单独的开头画面
  const chapterIntroTitleInput = null;
  const chapterIntroDescInput = null;
  const chapterIntroBgInput = null;
  const chapterIntroBgmInput = null;
  const saveChapterBtn = document.getElementById('saveChapterBtn');
  const previewChapterBtn = document.getElementById('previewChapterBtn');

  // 菜单相关元素
  const menuSettingsBtn = document.getElementById('menuSettingsBtn');
  // 旧的菜单编辑区域已被模态框替代，不再直接使用
  const menuEditorEl = document.getElementById('menuEditor');
  // 新的菜单模态框元素
  const menuEditorModal = document.getElementById('menuEditorModal');
  const menuModalTitle = document.getElementById('menuModalTitle');
  const menuModalDesc = document.getElementById('menuModalDesc');
  const menuModalBg = document.getElementById('menuModalBg');
  const menuModalBgm = document.getElementById('menuModalBgm');
  const saveMenuModalBtn = document.getElementById('saveMenuModalBtn');
  const previewMenuModalBtn = document.getElementById('previewMenuModalBtn');
  // 仍然保持原编辑区域控件的引用以向下兼容
  const menuTitleInput = document.getElementById('menuTitle');
  const menuDescInput = document.getElementById('menuDesc');
  const menuBgInput = document.getElementById('menuBg');
  const menuBgmInput = document.getElementById('menuBgm');
  const saveMenuBtn = document.getElementById('saveMenuBtn');
  const previewMenuBtn = document.getElementById('previewMenuBtn');

  // 导出全部文本按钮
  const exportAllTextBtn = document.getElementById('exportAllTextBtn');

  // 游戏设置相关元素
  const settingsBtn = document.getElementById('settingsBtn');
  const settingsModal = document.getElementById('settingsModal');
  const resolutionWidthInput = document.getElementById('resolutionWidth');
  const resolutionHeightInput = document.getElementById('resolutionHeight');
  const saveSettingsBtn = document.getElementById('saveSettingsBtn');

  // 返回项目管理按钮
  const backToMenuEl = document.getElementById('backToMenu');

  const previewOverlay = document.getElementById('previewOverlay');
  const previewBackground = document.getElementById('previewBackground');
  const previewContent = document.getElementById('previewContent');

  // 新增：预览容器与视频元素以及退出按钮
  const previewContainer = document.getElementById('previewContainer');
  const previewVideo = document.getElementById('previewVideo');
  const exitPreviewBtn = document.getElementById('exitPreviewBtn');

  // 用于记录预览时绑定的缩放事件的清理函数
  let previewScaleCleanup = null;

  /**
   * 根据项目菜单背景更新项目封面显示区。仅当背景是图片时显示。
   */
  function updateProjectCover() {
    const coverEl = document.getElementById('projectCover');
    if (!coverEl) return;
    const bg = project.menu && project.menu.background;
    if (bg && typeof bg === 'string' && bg.startsWith('data:image')) {
      coverEl.style.backgroundImage = `url(${bg})`;
    } else {
      coverEl.style.backgroundImage = '';
    }
  }

  let currentChapterId = null;
  let currentNodeId = null;

  // 标记在保存节点时是否需要抑制弹窗提示。自动切换节点时会设为 true，
  // 以便在后台保存当前节点不弹出“节点已保存”的提示。
  let suppressNodeSaveAlert = false;

  // 当前选中的角色库索引，用于在左侧列表和右侧详情中同步显示
  let selectedLibraryIndex = null;

  // 全局预览 BGM 音频
  let previewBgmAudio = null;

  // 过场动画计时器，用于在过场结束后自动跳转
  let cutsceneTimer = null;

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
            // 保存文件名以供显示
            node.backgroundName = file.name;
            if (backgroundFileLabel) backgroundFileLabel.textContent = file.name;
          }
        };
        reader.readAsDataURL(file);
      } else {
        // 清除标签
        if (backgroundFileLabel) backgroundFileLabel.textContent = '';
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
            node.bgmName = file.name;
            if (bgmFileLabel) bgmFileLabel.textContent = file.name;
          }
        };
        reader.readAsDataURL(file);
      } else {
        if (bgmFileLabel) bgmFileLabel.textContent = '';
      }
    });
  }

  // 章节开头相关上传事件已移除

  // 菜单背景上传
  if (menuBgInput) {
    menuBgInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (ev) => {
        project.menu.background = ev.target.result;
        updateProjectCover();
        };
        reader.readAsDataURL(file);
      }
    });
  }
  // 菜单 BGM 上传
  if (menuBgmInput) {
    menuBgmInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (ev) => {
          project.menu.bgm = ev.target.result;
        };
        reader.readAsDataURL(file);
      }
    });
  }

  // 新模态框中的菜单背景上传
  if (menuModalBg) {
    menuModalBg.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (ev) => {
        project.menu.background = ev.target.result;
        updateProjectCover();
        };
        reader.readAsDataURL(file);
      }
    });
  }
  // 新模态框中的菜单 BGM 上传
  if (menuModalBgm) {
    menuModalBgm.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (ev) => {
          project.menu.bgm = ev.target.result;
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
  /**
   * 渲染角色库：根据选中索引重新生成列表和详情。
   */
  function renderCharacterLibrary() {
    // 调整当前选中索引
    if (project.characterLibrary.length === 0) {
      selectedLibraryIndex = null;
    } else if (selectedLibraryIndex === null || selectedLibraryIndex >= project.characterLibrary.length) {
      selectedLibraryIndex = 0;
    }
    renderCharacterList();
    renderCharacterDetails();
  }

  /**
   * 渲染左侧角色列表。
   */
  function renderCharacterList() {
    if (!characterListPanel) return;
    // 保存添加按钮引用以便重新附加
    const addBtn = document.getElementById('addLibraryCharBtn');
    // 清空列表但保留添加按钮
    characterListPanel.innerHTML = '';
    // 插入角色项
    project.characterLibrary.forEach((char, index) => {
      const item = document.createElement('div');
      item.className = 'character-item';
      if (index === selectedLibraryIndex) item.classList.add('selected');
      // 头像预览
      const img = document.createElement('img');
      if (char.avatar) {
        img.src = char.avatar;
      } else {
        img.style.background = '#ddd';
      }
      item.appendChild(img);
      // 名字
      const nameSpan = document.createElement('span');
      nameSpan.textContent = char.name || '未命名角色';
      item.appendChild(nameSpan);
      item.onclick = () => {
        selectedLibraryIndex = index;
        renderCharacterLibrary();
      };
      characterListPanel.appendChild(item);
    });
    // 将添加按钮插入底部
    if (addBtn) {
      characterListPanel.appendChild(addBtn);
    }
  }

  /**
   * 渲染右侧角色详情。
   */
  function renderCharacterDetails() {
    if (!characterDetailsPanel) return;
    characterDetailsPanel.innerHTML = '';
    const idx = selectedLibraryIndex;
    if (idx === null || !project.characterLibrary[idx]) {
      // 无选中角色
      const emptyMsg = document.createElement('p');
      emptyMsg.textContent = '暂无角色，请点击左侧添加角色';
      characterDetailsPanel.appendChild(emptyMsg);
      return;
    }
    const char = project.characterLibrary[idx];
    // 角色名
    const nameLabel = document.createElement('label');
    nameLabel.textContent = '角色名';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.value = char.name || '';
    nameInput.oninput = () => {
      char.name = nameInput.value;
      // 更新列表显示
      renderCharacterList();
    };
    nameLabel.appendChild(nameInput);
    characterDetailsPanel.appendChild(nameLabel);
    // 描述
    const descLabel = document.createElement('label');
    descLabel.textContent = '描述';
    const descInput = document.createElement('textarea');
    descInput.rows = 3;
    descInput.value = char.description || '';
    descInput.oninput = () => {
      char.description = descInput.value;
    };
    descLabel.appendChild(descInput);
    characterDetailsPanel.appendChild(descLabel);
    // 头像预览与上传
    const avatarPreview = document.createElement('img');
    avatarPreview.className = 'character-avatar-preview';
    if (char.avatar) {
      avatarPreview.src = char.avatar;
    } else {
      avatarPreview.style.background = '#ddd';
    }
    characterDetailsPanel.appendChild(avatarPreview);
    const avatarLabel = document.createElement('label');
    avatarLabel.textContent = '上传头像';
    const avatarInput = document.createElement('input');
    avatarInput.type = 'file';
    avatarInput.accept = 'image/*';
    // 上传头像提示文本
    const avatarPreviewSpan = document.createElement('span');
    avatarPreviewSpan.style.marginLeft = '0.5rem';
    // 如果已有头像数据，显示已上传
    avatarPreviewSpan.textContent = char.avatar ? '已上传' : '';
    avatarInput.onchange = (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (ev) => {
          char.avatar = ev.target.result;
          avatarPreview.src = char.avatar;
          // 更新列表显示
          renderCharacterList();
          // 更新上传提示
          avatarPreviewSpan.textContent = '已上传';
        };
        reader.readAsDataURL(file);
      } else {
        // 取消选择时清空提示
        avatarPreviewSpan.textContent = '';
      }
    };
    avatarLabel.appendChild(avatarInput);
    avatarLabel.appendChild(avatarPreviewSpan);
    characterDetailsPanel.appendChild(avatarLabel);
    // 立绘状态列表
    const spritesContainer = document.createElement('div');
    spritesContainer.className = 'sprites-container';
    const spritesTitle = document.createElement('h4');
    spritesTitle.textContent = '立绘状态';
    spritesContainer.appendChild(spritesTitle);
    if (!char.sprites) char.sprites = [];
    char.sprites.forEach((spr, sIdx) => {
      const sprItem = document.createElement('div');
      sprItem.className = 'sprite-item';
      // 状态名输入
      const labelInput = document.createElement('input');
      labelInput.type = 'text';
      labelInput.placeholder = '状态名，例如 待机';
      labelInput.value = spr.label || '';
      labelInput.oninput = () => {
        spr.label = labelInput.value;
      };
      sprItem.appendChild(labelInput);
      // 上传立绘文件
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/*';
      fileInput.onchange = (e) => {
        const file = e.target.files[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = (ev) => {
            spr.data = ev.target.result;
            // 预览提示
            previewSpan.textContent = '已上传';
          };
          reader.readAsDataURL(file);
        }
      };
      sprItem.appendChild(fileInput);
      // 上传状态提示
      const previewSpan = document.createElement('span');
      previewSpan.style.marginLeft = '0.5rem';
      previewSpan.textContent = spr.data ? '已上传' : '';
      sprItem.appendChild(previewSpan);
      // 删除立绘按钮
      const removeSprBtn = document.createElement('button');
      removeSprBtn.className = 'remove-btn';
      removeSprBtn.type = 'button';
      removeSprBtn.textContent = '删除立绘';
      removeSprBtn.onclick = () => {
        char.sprites.splice(sIdx, 1);
        renderCharacterDetails();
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
      renderCharacterDetails();
    };
    spritesContainer.appendChild(addSpriteBtn);
    characterDetailsPanel.appendChild(spritesContainer);
    // 删除角色按钮
    const deleteCharBtn = document.createElement('button');
    deleteCharBtn.className = 'remove-btn';
    deleteCharBtn.type = 'button';
    deleteCharBtn.textContent = '删除角色';
    deleteCharBtn.onclick = () => {
      project.characterLibrary.splice(idx, 1);
      // 调整索引
      if (project.characterLibrary.length === 0) {
        selectedLibraryIndex = null;
      } else if (idx >= project.characterLibrary.length) {
        selectedLibraryIndex = project.characterLibrary.length - 1;
      }
      renderCharacterLibrary();
    };
    characterDetailsPanel.appendChild(deleteCharBtn);
  }

  /**
   * 向角色库添加一个新角色。
   */
  function addLibraryCharacter() {
    // 新增角色包含空 avatar 属性
    project.characterLibrary.push({ name: '', description: '', avatar: '', sprites: [] });
    // 选中新添加的角色
    selectedLibraryIndex = project.characterLibrary.length - 1;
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
      // 新增：章节简介字段
      desc: '',
      // 每个章节包含自己的节点和起始节点标识
      nodes: [],
      startNodeId: null,
      // 章节在流程图中的位置
      x: 50 + (newChapterIndex - 1) * 350,
      y: 50,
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
    // 填充章节标题。章节不再有单独的开头设置
    chapterTitleInput.value = chapter.title || '';
    // 设置章节简介
    if (chapterDescInput) {
      chapterDescInput.value = chapter.desc || '';
    }
  }

  /**
   * 保存当前章节的设置。
   */
  function saveCurrentChapter() {
    const chapter = getCurrentChapter();
    if (!chapter) return;
    chapter.title = chapterTitleInput.value.trim() || chapter.id;
    // 保存章节简介
    if (chapterDescInput) {
      chapter.desc = chapterDescInput.value.trim();
    }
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
    // 直接进入章节的起始节点，不再显示章节 intro
    showPreview(chapter.startNodeId);
  }

  /**
   * 绘制流程图，包括节点盒子和连线。
   * 节点位置保存在 node.x/node.y 中，可拖动改变。
   */
  function renderFlowchart() {
    if (!flowchartContainer) return;
    // 清空容器和连线
    flowchartContainer.innerHTML = '';
    while (flowchartLines.firstChild) {
      flowchartLines.removeChild(flowchartLines.firstChild);
    }
    flowNodeElements = {};
    // 遍历所有章节，创建章节容器以及内部节点
    project.chapters.forEach((chapter) => {
      // 创建章节容器
      const cont = document.createElement('div');
      cont.className = 'chapter-container';
      cont.dataset.chapterId = chapter.id;
      // 确定章节位置
      const cx = typeof chapter.x === 'number' ? chapter.x : 50;
      const cy = typeof chapter.y === 'number' ? chapter.y : 50;
      chapter.x = cx;
      chapter.y = cy;
      cont.style.left = cx + 'px';
      cont.style.top = cy + 'px';
      // 计算章节容器尺寸，基于内部节点的最大位置
      let width = 200;
      let height = 100;
      if (chapter.nodes && chapter.nodes.length) {
        let maxX = 0;
        let maxY = 0;
        chapter.nodes.forEach(n => {
          const nodeWidth = 140; // approximate width of a node plus margin
          const nodeHeight = 60; // approximate height plus margin
          maxX = Math.max(maxX, (n.x || 0) + nodeWidth);
          maxY = Math.max(maxY, (n.y || 0) + nodeHeight);
        });
        width = Math.max(width, maxX + 20);
        height = Math.max(height, maxY + 40);
      }
      cont.style.width = width + 'px';
      cont.style.height = height + 'px';
      cont.style.position = 'absolute';
      // 章节标题
      const header = document.createElement('div');
      header.className = 'chapter-title' + (chapter.id === currentChapterId ? ' selected' : '');
      header.textContent = chapter.title || chapter.id;
      // 点击选择章节
      header.onclick = (ev) => {
        ev.stopPropagation();
        selectChapter(chapter.id);
      };
      // 拖动章节容器
      header.onmousedown = (ev) => {
        const startX = ev.clientX;
        const startY = ev.clientY;
        const initX = chapter.x;
        const initY = chapter.y;
        let moved = false;
        function onMove(event) {
          moved = true;
          const dx = event.clientX - startX;
          const dy = event.clientY - startY;
          chapter.x = initX + dx;
          chapter.y = initY + dy;
          cont.style.left = chapter.x + 'px';
          cont.style.top = chapter.y + 'px';
          drawConnections();
        }
        function onUp(event) {
          document.removeEventListener('mousemove', onMove);
          document.removeEventListener('mouseup', onUp);
        }
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        ev.preventDefault();
      };
      cont.appendChild(header);
      // 创建节点
      chapter.nodes.forEach(node => {
        const el = document.createElement('div');
        el.className = 'flow-node' + (node.id === currentNodeId ? ' selected' : '');
        el.dataset.nodeId = node.id;
        el.textContent = node.title || node.id;
        // 设置节点相对位置
        const nx = typeof node.x === 'number' ? node.x : 50;
        const ny = typeof node.y === 'number' ? node.y : 50;
        node.x = nx;
        node.y = ny;
        el.style.position = 'absolute';
        el.style.left = nx + 'px';
        el.style.top = ny + 'px';
        // 禁用右键菜单，用于连接
        el.oncontextmenu = (ev) => {
          ev.preventDefault();
        };
        // 鼠标按下：左键拖动节点，右键或按 Ctrl 键拖动连接
        el.onmousedown = (e) => {
          // 右键或 Ctrl 键：开始连接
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
          function onMouseMove(ev2) {
            dragged = true;
            const dx = ev2.clientX - startX;
            const dy = ev2.clientY - startY;
            node.x = initX + dx;
            node.y = initY + dy;
            el.style.left = node.x + 'px';
            el.style.top = node.y + 'px';
            drawConnections();
            // 更新章节容器尺寸
            updateChapterContainerSize(chapter.id);
          }
          function onMouseUp(ev2) {
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
            // 无论是否拖动，都在释放鼠标时选中该节点。
            // 这样可以保证点击节点后会切换编辑视图，即使鼠标稍微移动导致 dragged 为 true。
            selectNode(node.id);
          }
          document.addEventListener('mousemove', onMouseMove);
          document.addEventListener('mouseup', onMouseUp);
          e.preventDefault();
        };
        cont.appendChild(el);
        // 记录节点元素与其章节
        flowNodeElements[node.id] = { el: el, chapterId: chapter.id };
      });
      flowchartContainer.appendChild(cont);

      // 如果章节有简介，则在章节容器下方显示
      if (chapter.desc) {
        const descEl = document.createElement('div');
        descEl.className = 'chapter-desc';
        descEl.textContent = chapter.desc;
        // 放置在章节容器下方 8px 处
        const contHeight = parseFloat(cont.style.height) || cont.offsetHeight || 0;
        descEl.style.left = chapter.x + 'px';
        descEl.style.top = (chapter.y + contHeight + 8) + 'px';
        flowchartContainer.appendChild(descEl);
      }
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
    // 遍历所有章节和节点，绘制连线。允许跨章节连接
    project.chapters.forEach(chapter => {
      chapter.nodes.forEach(node => {
        if (!node.options) return;
        node.options.forEach(opt => {
          const srcData = flowNodeElements[node.id];
          const tgtData = flowNodeElements[opt.next];
          if (!srcData || !tgtData) return;
          const srcEl = srcData.el;
          const tgtEl = tgtData.el;
          const rectStart = srcEl.getBoundingClientRect();
          const rectEnd = tgtEl.getBoundingClientRect();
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
    });

    // 取消绘制章节之间的橙色虚线，使用节点连线即可
  }

  /**
   * 更新指定章节容器的宽度和高度，使其包裹所有节点。
   * @param {string} chapterId
   */
  function updateChapterContainerSize(chapterId) {
    const chapter = project.chapters.find(ch => ch.id === chapterId);
    if (!chapter) return;
    const cont = document.querySelector(`.chapter-container[data-chapter-id="${chapterId}"]`);
    if (!cont) return;
    let maxX = 0;
    let maxY = 0;
    chapter.nodes.forEach(n => {
      const item = flowNodeElements[n.id];
      if (!item) return;
      const nEl = item.el;
      const w = nEl.offsetWidth;
      const h = nEl.offsetHeight;
      maxX = Math.max(maxX, (n.x || 0) + w + 20);
      maxY = Math.max(maxY, (n.y || 0) + h + 20);
    });
    const minWidth = 200;
    const minHeight = 100;
    cont.style.width = Math.max(minWidth, maxX) + 'px';
    cont.style.height = Math.max(minHeight, maxY) + 'px';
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
    const sourceData = flowNodeElements[sourceNode.id];
    const sourceEl = sourceData ? sourceData.el : null;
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
          // 寻找目标节点（可跨章节）
          const targetNode = findNodeById(targetId);
          if (targetNode) {
            // 如果跨章节连接，则自动设置下一章节的起始节点
            const defaultText = targetNode.title ? `前往 ${targetNode.title}` : '下一节点';
            if (!sourceNode.options) sourceNode.options = [];
            sourceNode.options.push({ text: defaultText, next: targetId });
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
    // 在切换至新节点之前，保存当前节点的修改（若有）。
    // 由于这里是自动保存，为避免弹出提示框，将 suppressNodeSaveAlert 设为 true。
    if (currentNodeId && currentNodeId !== id) {
      suppressNodeSaveAlert = true;
      saveCurrentNode();
      suppressNodeSaveAlert = false;
    }
    // 查找该节点所属章节
    let node = null;
    let nodeChapter = null;
    for (const ch of project.chapters) {
      const found = ch.nodes.find(n => n.id === id);
      if (found) {
        node = found;
        nodeChapter = ch;
        break;
      }
    }
    if (!node) return;
    currentNodeId = id;
    // 当选择的节点属于不同章节时，自动切换当前章节
    if (!currentChapterId || currentChapterId !== nodeChapter.id) {
      currentChapterId = nodeChapter.id;
    }
    // 高亮选中
    updateNodeList();
    // 填充编辑器
    editorTitleEl.textContent = `正在编辑 ${node.title || id}`;
    // 显示节点编辑器，隐藏章节编辑器
    editorContentEl.classList.remove('hidden');
    chapterEditorEl.classList.add('hidden');
    nodeTitleInput.value = node.title || '';
    // 填充过场动画设置
    if (cutsceneCheckbox) {
      cutsceneCheckbox.checked = !!node.isCutscene;
    }
    if (cutsceneDurationInput) {
      // 如果保存的持续时长大于 0，则显示该值，否则留空
      cutsceneDurationInput.value = (typeof node.cutsceneDuration === 'number' && node.cutsceneDuration > 0) ? node.cutsceneDuration : '';
    }
    if (backgroundLoopCheckbox) {
      // 默认启用循环，若明确指定 false 则不循环
      backgroundLoopCheckbox.checked = (node.backgroundLoop !== false);
    }
    // 根据是否勾选过场动画显示或隐藏过场设置区域
    if (cutsceneSettingsEl) {
      if (cutsceneCheckbox && cutsceneCheckbox.checked) {
        cutsceneSettingsEl.style.display = '';
      } else {
        cutsceneSettingsEl.style.display = 'none';
      }
    }
    // 更新文件名标签：根据节点是否已有背景和 BGM 设置显示文本
    if (backgroundFileLabel) {
      if (node.background) {
        backgroundFileLabel.textContent = node.backgroundName || '已上传资源';
      } else {
        backgroundFileLabel.textContent = '';
      }
    }
    if (bgmFileLabel) {
      if (node.bgm) {
        bgmFileLabel.textContent = node.bgmName || '已上传资源';
      } else {
        bgmFileLabel.textContent = '';
      }
    }
    // 渲染对话与选项列表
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
      // 新增：是否为过场动画、过场持续时长、背景循环选项
      isCutscene: false,
      cutsceneDuration: 0,
      backgroundLoop: true,
      // 节点在章节容器中的相对位置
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
    // 保存过场动画设置
    if (cutsceneCheckbox) {
      node.isCutscene = cutsceneCheckbox.checked;
    }
    if (cutsceneDurationInput) {
      const dur = parseFloat(cutsceneDurationInput.value);
      node.cutsceneDuration = !isNaN(dur) && dur > 0 ? dur : 0;
    }
    if (backgroundLoopCheckbox) {
      node.backgroundLoop = backgroundLoopCheckbox.checked;
    }
    updateNodeList();
    // 如果 suppressNodeSaveAlert 为 true，则不弹出提示
    if (!suppressNodeSaveAlert) {
      alert('节点已保存。');
    }
  }

  // ------------------ 已废弃单节点角色处理 ------------------
  // 角色列表相关函数已废弃，因为现在使用全局角色库和对话选择来控制角色出场。

  // ------------------ Dialogue handling ------------------

  function renderDialogueList() {
    // 在重新渲染前记录当前滚动位置，以便渲染后恢复
    const prevScrollTop = editorContentEl ? editorContentEl.scrollTop : 0;
    Array.from(dialogueListEl.querySelectorAll('.dialogue-item')).forEach(el => el.remove());
    const chapter = getCurrentChapter();
    const node = chapter ? chapter.nodes.find(n => n.id === currentNodeId) : null;
    if (!node) return;
    node.dialogues.forEach((dlg, index) => {
      // 使用 flex 布局展示对话行：左侧头像，右侧控件
      const wrapper = document.createElement('div');
      wrapper.className = 'dialogue-item';
      // 允许拖拽排序：为对话条目设置可拖拽属性
      wrapper.draggable = true;
      // 记录被拖拽的源索引
      wrapper.addEventListener('dragstart', (e) => {
        // 存储拖拽源索引到 dataset，供 drop 时使用
        e.dataTransfer.setData('text/plain', index.toString());
        // 设置拖拽效果
        e.dataTransfer.effectAllowed = 'move';
      });
      // 在拖拽到其他条目时允许放置
      wrapper.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
      });
      // 处理放下事件：根据拖拽源与目标索引调整对话数组顺序
      wrapper.addEventListener('drop', (e) => {
        e.preventDefault();
        const srcIdxStr = e.dataTransfer.getData('text/plain');
        const srcIdx = parseInt(srcIdxStr, 10);
        const tgtElements = Array.from(dialogueListEl.querySelectorAll('.dialogue-item'));
        const tgtIdx = tgtElements.indexOf(wrapper);
        if (!isNaN(srcIdx) && tgtIdx >= 0 && srcIdx !== tgtIdx) {
          const moved = node.dialogues.splice(srcIdx, 1)[0];
          node.dialogues.splice(tgtIdx, 0, moved);
          renderDialogueList();
        }
      });
      // 头像容器：图像和旁白标签
      const avatarEl = document.createElement('img');
      avatarEl.className = 'dialogue-avatar';
      // 当为旁白时显示的文字标签
      const narratorLabel = document.createElement('span');
      narratorLabel.className = 'dialogue-narrator-label';
      narratorLabel.textContent = '旁白';
      wrapper.appendChild(avatarEl);
      wrapper.appendChild(narratorLabel);
      // 右侧容器
      const bodyEl = document.createElement('div');
      bodyEl.className = 'dialogue-body';
      wrapper.appendChild(bodyEl);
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
      bodyEl.appendChild(charSelect);
      // 立绘选择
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
      updateSpriteOptions();
      bodyEl.appendChild(spriteSelect);
      // 镜像选择
      const mirrorSelect = document.createElement('select');
      const mirrorOff = document.createElement('option');
      mirrorOff.value = 'false';
      mirrorOff.textContent = '正常';
      const mirrorOn = document.createElement('option');
      mirrorOn.value = 'true';
      mirrorOn.textContent = '镜像';
      mirrorSelect.appendChild(mirrorOff);
      mirrorSelect.appendChild(mirrorOn);
      mirrorSelect.value = dlg.mirror ? 'true' : 'false';
      mirrorSelect.onchange = () => { dlg.mirror = mirrorSelect.value === 'true'; };
      bodyEl.appendChild(mirrorSelect);
      // （删除大小选择，下拉框）默认立绘大小为全身
      // 水平位移滑条
      const offsetRow = document.createElement('div');
      offsetRow.className = 'offset-row';
      const offsetLabel = document.createElement('label');
      offsetLabel.textContent = '水平位移';
      const offsetRange = document.createElement('input');
      offsetRange.type = 'range';
      offsetRange.min = -50;
      offsetRange.max = 50;
      offsetRange.step = 1;
      offsetRange.value = typeof dlg.offsetX === 'number' ? dlg.offsetX : 0;
      const offsetVal = document.createElement('span');
      offsetVal.textContent = offsetRange.value + '%';
      offsetRange.addEventListener('input', () => {
        dlg.offsetX = Number(offsetRange.value);
        offsetVal.textContent = offsetRange.value + '%';
      });
      offsetRow.appendChild(offsetLabel);
      offsetRow.appendChild(offsetRange);
      offsetRow.appendChild(offsetVal);
      bodyEl.appendChild(offsetRow);

      // 大小滑条：控制角色立绘缩放百分比（50% - 150%）
      const scaleRow = document.createElement('div');
      scaleRow.className = 'offset-row';
      const scaleLabel = document.createElement('label');
      scaleLabel.textContent = '大小';
      const scaleRange = document.createElement('input');
      scaleRange.type = 'range';
      scaleRange.min = 50;
      scaleRange.max = 150;
      scaleRange.step = 5;
      scaleRange.value = typeof dlg.scale === 'number' ? dlg.scale : 100;
      const scaleVal = document.createElement('span');
      scaleVal.textContent = scaleRange.value + '%';
      scaleRange.addEventListener('input', () => {
        dlg.scale = Number(scaleRange.value);
        scaleVal.textContent = scaleRange.value + '%';
      });
      scaleRow.appendChild(scaleLabel);
      scaleRow.appendChild(scaleRange);
      scaleRow.appendChild(scaleVal);
      bodyEl.appendChild(scaleRow);

      // 垂直位移滑条：控制立绘的上下位置（-50% - 50%）
      const offsetYRow = document.createElement('div');
      offsetYRow.className = 'offset-row';
      const offsetYLabel = document.createElement('label');
      offsetYLabel.textContent = '垂直位移';
      const offsetYRange = document.createElement('input');
      offsetYRange.type = 'range';
      offsetYRange.min = -50;
      offsetYRange.max = 50;
      offsetYRange.step = 1;
      offsetYRange.value = typeof dlg.offsetY === 'number' ? dlg.offsetY : 0;
      const offsetYVal = document.createElement('span');
      offsetYVal.textContent = offsetYRange.value + '%';
      offsetYRange.addEventListener('input', () => {
        dlg.offsetY = Number(offsetYRange.value);
        offsetYVal.textContent = offsetYRange.value + '%';
      });
      offsetYRow.appendChild(offsetYLabel);
      offsetYRow.appendChild(offsetYRange);
      offsetYRow.appendChild(offsetYVal);
      bodyEl.appendChild(offsetYRow);
      // 对话文本输入
      const textInput = document.createElement('input');
      textInput.type = 'text';
      textInput.placeholder = '对话文本';
      textInput.value = dlg.text;
      textInput.onchange = () => { dlg.text = textInput.value; };
      bodyEl.appendChild(textInput);
      // 监听 Enter 键作为复制快捷键：按回车键直接复制当前对话行
      textInput.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          // 构造当前对话的副本并插入到下一行
          const newDlg = JSON.parse(JSON.stringify(dlg));
          node.dialogues.splice(index + 1, 0, newDlg);
          renderDialogueList();
        }
      });
      // 语音上传
      const audioInput = document.createElement('input');
      audioInput.type = 'file';
      audioInput.accept = 'audio/*';
      audioInput.onchange = (ev) => {
        const file = ev.target.files[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = (evt) => { dlg.audio = evt.target.result; };
          reader.readAsDataURL(file);
        }
      };
      bodyEl.appendChild(audioInput);
      // 删除按钮
      const removeBtn = document.createElement('button');
      removeBtn.className = 'remove-btn';
      removeBtn.textContent = '删除';
      removeBtn.type = 'button';
      removeBtn.onclick = () => {
        // 重新计算当前索引，防止引用过时
        const curIdx = node.dialogues.indexOf(dlg);
        if (curIdx >= 0) {
          node.dialogues.splice(curIdx, 1);
          renderDialogueList();
        }
      };
      // 复制按钮：复制当前对话行并插入到下一行
      const copyBtn = document.createElement('button');
      copyBtn.className = 'copy-btn';
      copyBtn.textContent = '复制';
      copyBtn.type = 'button';
      // 点击复制按钮：复制当前对话行并插入到下一行
      copyBtn.onclick = () => {
        const curIdx = node.dialogues.indexOf(dlg);
        if (curIdx >= 0) {
          const newDlg = JSON.parse(JSON.stringify(dlg));
          node.dialogues.splice(curIdx + 1, 0, newDlg);
          renderDialogueList();
        }
      };
      // 向上插入按钮：在当前对话行上方插入一个新的空白对话行
      const insertAboveBtn = document.createElement('button');
      insertAboveBtn.className = 'insert-above-btn';
      insertAboveBtn.textContent = '向上插入';
      insertAboveBtn.type = 'button';
      insertAboveBtn.onclick = () => {
        const curIdx = node.dialogues.indexOf(dlg);
        if (curIdx >= 0) {
          const newDialogue = {
            character: '',
            sprite: '',
            text: '',
            audio: '',
            position: 'left',
            mirror: false,
            size: 'full',
            offsetX: 0,
            scale: 100,
            offsetY: 0
          };
          node.dialogues.splice(curIdx, 0, newDialogue);
          renderDialogueList();
        }
      };
      // 按钮顺序调整：先复制、再向上插入、最后删除
      bodyEl.appendChild(copyBtn);
      bodyEl.appendChild(insertAboveBtn);
      bodyEl.appendChild(removeBtn);
      // 更新头像显示
      function updateAvatar() {
        const selectedName = charSelect.value;
        const charObj = project.characterLibrary.find(c => c.name === selectedName);
        if (selectedName && charObj && charObj.avatar) {
          avatarEl.src = charObj.avatar;
          avatarEl.style.display = '';
          narratorLabel.style.display = 'none';
        } else {
          // 如果没有选择角色，则隐藏图像，显示旁白文字
          avatarEl.src = '';
          avatarEl.style.display = 'none';
          narratorLabel.style.display = '';
        }
      }
      updateAvatar();
      // 重写角色选择改变事件：需更新立绘列表及头像
      charSelect.onchange = () => {
        dlg.character = charSelect.value;
        updateSpriteOptions();
        updateAvatar();
      };
      // 立绘选择改变
      spriteSelect.onchange = () => { dlg.sprite = spriteSelect.value; };
      // 最终插入对话列表
      dialogueListEl.insertBefore(wrapper, addDialogueBtn);
    });

    // 渲染结束后恢复之前的滚动位置，避免因添加或复制对话导致页面滚动到顶部
    if (editorContentEl) {
      editorContentEl.scrollTop = prevScrollTop;
    }
  }

  function addDialogue() {
    const chapter = getCurrentChapter();
    const node = chapter ? chapter.nodes.find(n => n.id === currentNodeId) : null;
    if (!node) return;
    // 新建对话行时设置默认站位（左侧）、正常方向和全身大小
    // 新建对话行时设置默认站位、方向、大小，以及水平/垂直位移和缩放比例
    node.dialogues.push({
      character: '',
      sprite: '',
      text: '',
      audio: '',
      position: 'left',
      mirror: false,
      size: 'full',
      offsetX: 0,
      // 缩放百分比，100 表示原始大小
      scale: 100,
      // 垂直位移百分比，单位为 vmax
      offsetY: 0
    });
    renderDialogueList();
  }

  function collectDialogues() {
    const chapter = getCurrentChapter();
    const node = chapter ? chapter.nodes.find(n => n.id === currentNodeId) : null;
      return node ? node.dialogues.map(d => ({
      character: d.character,
      sprite: d.sprite,
      text: d.text,
      audio: d.audio,
      position: d.position || 'left',
      mirror: !!d.mirror,
      size: d.size || 'full',
      offsetX: typeof d.offsetX === 'number' ? d.offsetX : 0,
      // 导出缩放和垂直位移：如果未设置则使用默认值
      scale: typeof d.scale === 'number' ? d.scale : 100,
      offsetY: typeof d.offsetY === 'number' ? d.offsetY : 0
    })) : [];
  }

  // ------------------ Options handling ------------------

  function updateOptionTargetSelect(selectEl, currentVal) {
    // Clear and repopulate options
    selectEl.innerHTML = '';
    // 将所有章节的节点都列出，允许跨章节选择目标
    project.chapters.forEach(ch => {
      ch.nodes.forEach(n => {
        const optEl = document.createElement('option');
        optEl.value = n.id;
        // 文本包含章节标题和节点标题，便于区分
        const chapterLabel = ch.title || ch.id;
        const nodeLabel = n.title || n.id;
        optEl.textContent = `${chapterLabel} - ${nodeLabel}`;
        selectEl.appendChild(optEl);
      });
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
        // 选项目标变化后需要重绘连线
        drawConnections();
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
    // 默认链接到项目中的第一个节点（可能跨章节）
    let defaultNext = '';
    for (const ch of project.chapters) {
      if (ch.nodes && ch.nodes.length) {
        defaultNext = ch.nodes[0].id;
        break;
      }
    }
    node.options.push({ text: '', next: defaultNext });
    renderOptionsList();
  }

  function collectOptions() {
    const chapter = getCurrentChapter();
    const node = chapter ? chapter.nodes.find(n => n.id === currentNodeId) : null;
    return node ? node.options.map(opt => ({ text: opt.text, next: opt.next })) : [];
  }

  /**
   * 设置预览容器的尺寸并根据当前窗口大小缩放。
   * 调用该函数时会根据项目的分辨率设置容器大小，并添加 resize 事件监听。
   * 返回一个清理函数，用于在预览结束时移除 resize 监听。
   */
  function setupPreviewContainer() {
    // 预览容器的大小以项目分辨率为基准，并通过缩放保持比例居中显示
    if (!previewContainer) return () => {};
    const res = project.resolution || { width: 1280, height: 720 };
    const baseW = typeof res.width === 'number' && res.width > 0 ? res.width : 1280;
    const baseH = typeof res.height === 'number' && res.height > 0 ? res.height : 720;
    // 设置基础宽高
    previewContainer.style.width = baseW + 'px';
    previewContainer.style.height = baseH + 'px';
    // 使用 transform 缩放而不是修改宽高，以确保 flex 布局能够正确居中容器
    previewContainer.style.transformOrigin = 'center center';
    // 调整缩放
    function adjust() {
      // 预留 5% 的边距，使容器不会紧贴浏览器边缘
      const availableW = window.innerWidth * 0.9;
      const availableH = window.innerHeight * 0.9;
      const scale = Math.min(availableW / baseW, availableH / baseH);
      previewContainer.style.transform = `scale(${scale})`;
    }
    // 初始调整
    adjust();
    window.addEventListener('resize', adjust);
    // 返回清理函数
    return () => {
      window.removeEventListener('resize', adjust);
      // 清除 transform，恢复原样
      previewContainer.style.transform = '';
    };
  }

  /**
   * 自动保存工程到本地存储。不会弹出提示。
   */
  function autoSaveProject() {
    if (!currentProjectName) return;
    try {
      // 更新项目名称列表
      const namesStr = localStorage.getItem('project_names');
      let names = [];
      if (namesStr) {
        try { names = JSON.parse(namesStr); } catch (err) { names = []; }
      }
      if (!Array.isArray(names)) names = [];
      if (!names.includes(currentProjectName)) {
        names.push(currentProjectName);
        localStorage.setItem('project_names', JSON.stringify(names));
      }
      localStorage.setItem('project_' + currentProjectName, JSON.stringify(project));
    } catch (err) {
      console.error('自动保存失败：', err);
    }
  }

  // ------------------ Preview functionality ------------------

  function showPreview(nodeId) {
    const node = findNodeById(nodeId);
    if (!node) {
      alert('未找到节点。');
      return;
    }
    // Setup preview overlay and container
    previewOverlay.classList.remove('hidden');
    // 设置预览容器大小并缩放
    if (previewScaleCleanup) {
      try { previewScaleCleanup(); } catch (err) {}
    }
    previewScaleCleanup = setupPreviewContainer();
    // 处理背景图像或视频
    if (node.background && typeof node.background === 'string' && node.background.startsWith('data:video')) {
      // 视频背景
      if (previewVideo) {
        previewVideo.src = node.background;
        // 根据节点的背景循环设置调整 video 元素循环属性（默认循环）
        if (typeof node.backgroundLoop === 'boolean') {
          previewVideo.loop = node.backgroundLoop;
        } else {
          previewVideo.loop = true;
        }
        previewVideo.classList.remove('hidden');
        try { previewVideo.currentTime = 0; previewVideo.play(); } catch (err) {}
      }
      if (previewBackground) {
        previewBackground.style.display = 'none';
        previewBackground.style.backgroundImage = 'none';
      }
    } else {
      // 图片背景
      if (previewVideo) {
        try { previewVideo.pause(); } catch (err) {}
        previewVideo.src = '';
        previewVideo.classList.add('hidden');
      }
      if (previewBackground) {
        previewBackground.style.display = '';
        previewBackground.style.backgroundImage = node.background ? `url('${node.background}')` : 'none';
      }
    }
    // 停止之前的 BGM
    if (previewBgmAudio) {
      try { previewBgmAudio.pause(); } catch (err) {}
      previewBgmAudio = null;
    }
    // 播放本节点 BGM
    if (node.bgm) {
      previewBgmAudio = new Audio(node.bgm);
      previewBgmAudio.loop = true;
      try { previewBgmAudio.play(); } catch (err) {}
    }

    // 如果该节点是过场动画，则在播放背景后自动跳转，无需展示对话和选项
    if (node.isCutscene) {
      // 隐藏对话内容和角色立绘
      previewContent.innerHTML = '';
      previewContent.style.display = 'none';
      const previewCharsEl = document.getElementById('previewCharacters');
      if (previewCharsEl) previewCharsEl.innerHTML = '';
      // 设置背景循环属性（再次确保）
      if (node.background && typeof node.background === 'string' && node.background.startsWith('data:video') && previewVideo) {
        if (typeof node.backgroundLoop === 'boolean') {
          previewVideo.loop = node.backgroundLoop;
        }
      }
      // 确定下一个节点：取第一个选项的 next 字段（如果存在）
      let nextNodeId = null;
      if (node.options && node.options.length > 0) {
        nextNodeId = node.options[0].next;
      }
      // 清除之前的计时器
      if (cutsceneTimer) {
        clearTimeout(cutsceneTimer);
        cutsceneTimer = null;
      }
      const proceed = () => {
        // 恢复显示对话内容区域
        previewContent.style.display = '';
        if (nextNodeId) {
          showPreview(nextNodeId);
        } else {
          hidePreview();
        }
      };
      if (node.background && typeof node.background === 'string' && node.background.startsWith('data:video') && previewVideo) {
        // 如果设置了自定义持续时长
        if (node.cutsceneDuration && node.cutsceneDuration > 0) {
          cutsceneTimer = setTimeout(() => {
            cutsceneTimer = null;
            proceed();
          }, node.cutsceneDuration * 1000);
        } else {
          // 使用视频播放结束事件
          previewVideo.onended = () => {
            proceed();
          };
        }
      } else {
        // 图片背景或无视频：使用自定义持续时长或默认 3 秒
        const duration = (node.cutsceneDuration && node.cutsceneDuration > 0) ? node.cutsceneDuration : 3;
        cutsceneTimer = setTimeout(() => {
          cutsceneTimer = null;
          proceed();
        }, duration * 1000);
      }
      return;
    }

    // 动态角色显示：最多两人同时在屏幕上。新角色出现时顶掉最久未说话的角色。
    const previewCharsEl = document.getElementById('previewCharacters');
    // 两个站位：left 和 right
    const charSlots = { left: null, right: null };
    const lastActive = {};
    const currentSprites = {};
    // 存储每个角色当前的镜像与大小设置
    const currentProps = {};
    /**
     * 分配角色到指定站位。如果提供 position，则强制分配。
     * 如果未提供 position，则按旧逻辑动态分配。
     */
    function assignCharacter(ch, pos) {
      if (!ch) return;
      if (pos) {
        // 如果该角色已经在目标位置，则不处理
        if (charSlots[pos] === ch) return;
        // 清除当前角色在另一位置
        if (charSlots.left === ch) charSlots.left = null;
        if (charSlots.right === ch) charSlots.right = null;
        // 将现有占用该位置的角色移除
        charSlots[pos] = ch;
        return;
      }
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
    /**
     * 更新屏幕上角色显示，同时根据 currentProps 应用镜像和大小等样式。
     */
    function updateCharacterDisplay(activeChar) {
      previewCharsEl.innerHTML = '';
      ['left', 'right'].forEach(pos => {
        const chName = charSlots[pos];
        const img = document.createElement('img');
        // 默认样式：绝对定位用于自定义左右位置
        img.style.position = 'absolute';
        // 当存在角色时渲染立绘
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
      // 应用镜像、大小以及自定义偏移设置
      const props = currentProps[chName] || {};
      const transforms = [];
      // 镜像
      if (props.mirror) transforms.push('scaleX(-1)');
      // 基础缩放因子：半身与全身的基础比例
      const baseScale = props.size === 'half' ? 1.7 : 1.3;
      const scale = (typeof props.scale === 'number' ? props.scale : 100) / 100;
      const totalScale = baseScale * scale;
      transforms.push('scale(' + totalScale + ')');
      // 如果用户设置了水平偏移，则使用 vmax 单位；否则不作默认水平偏移，
      // 因为我们将水平定位由 left 属性控制在屏幕的 1/3 或 2/3 处。
      const offsetXVal = typeof props.offsetX === 'number' ? props.offsetX : 0;
      if (offsetXVal) {
        transforms.push('translateX(' + offsetXVal + 'vmax)');
      }
      // 垂直偏移使用 vh 单位，基于角色容器高度调整。用户 offsetY 控制。
      const offsetYVal = typeof props.offsetY === 'number' ? props.offsetY : 0;
      if (offsetYVal) {
        transforms.push('translateY(' + offsetYVal + 'vh)');
      }
      // 默认将角色中心对齐容器中心
      transforms.unshift('translate(-50%, -50%)');
      img.style.transform = transforms.join(' ');
      img.style.transformOrigin = 'center center';
      // 将角色放置在画面中心：水平和垂直居中。
      // 使用 top/left 50% 并配合 translate(-50%, -50%) 使角色中心位于容器中心。
      img.style.left = '50%';
      img.style.top = '50%';
      // 所有角色全不透明
      img.classList.remove('inactive');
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
          // 按对话设置的站位、镜像和大小分配角色
          assignCharacter(dlg.character, dlg.position);
          currentSprites[dlg.character] = dlg.sprite;
          currentProps[dlg.character] = {
            mirror: !!dlg.mirror,
            size: dlg.size || 'full',
            offsetX: (typeof dlg.offsetX === 'number' ? dlg.offsetX : 0),
            scale: (typeof dlg.scale === 'number' ? dlg.scale : 100),
            offsetY: (typeof dlg.offsetY === 'number' ? dlg.offsetY : 0)
          };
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
    // 重置背景与视频
    if (previewBackground) {
      previewBackground.style.backgroundImage = 'none';
      previewBackground.style.display = '';
    }
    if (previewVideo) {
      try { previewVideo.pause(); } catch (err) {}
      previewVideo.src = '';
      previewVideo.classList.add('hidden');
    }
    // 停止 BGM
    if (previewBgmAudio) {
      try { previewBgmAudio.pause(); } catch (err) {}
      previewBgmAudio = null;
    }
    // 移除缩放监听
    if (previewScaleCleanup) {
      try { previewScaleCleanup(); } catch (err) {}
      previewScaleCleanup = null;
    }

    // 清除过场动画定时器并移除视频结束事件
    if (cutsceneTimer) {
      clearTimeout(cutsceneTimer);
      cutsceneTimer = null;
    }
    if (previewVideo) {
      previewVideo.onended = null;
    }
  }

  // ------------------ Menu (Start Screen) handling ------------------
  /**
   * 打开菜单设置模态框。
   */
  function openMenuEditorModal() {
    // 初始化模态框字段
    if (menuModalTitle) menuModalTitle.value = project.menu.title || '';
    if (menuModalDesc) menuModalDesc.value = project.menu.description || '';
    // 清空文件输入（浏览器安全限制下无法设置 value）
    if (menuModalBg) menuModalBg.value = '';
    if (menuModalBgm) menuModalBgm.value = '';
    // 显示模态框
    menuEditorModal.classList.remove('hidden');
  }

  /**
   * 关闭菜单设置模态框。
   */
  function closeMenuEditorModal() {
    menuEditorModal.classList.add('hidden');
  }

  /**
   * 从菜单模态框保存设置。
   */
  function saveMenuFromModal() {
    if (menuModalTitle) project.menu.title = menuModalTitle.value.trim();
    if (menuModalDesc) project.menu.description = menuModalDesc.value.trim();
    // 保存背景
    // 文件输入通过事件监听读取，这里仅在用户选择文件后处理
    // 更新项目封面显示
    updateProjectCover();
    alert('首页已保存。');
    closeMenuEditorModal();
  }

  /**
   * 从菜单模态框预览菜单。
   */
  function previewMenuFromModal() {
    // 先保存设置但不关闭
    if (menuModalTitle) project.menu.title = menuModalTitle.value.trim();
    if (menuModalDesc) project.menu.description = menuModalDesc.value.trim();
    // 文件输入通过事件监听读取，这里仅在用户选择文件后处理
    closeMenuEditorModal();
    previewMenu();
  }

  /**
   * 根据 project.menu 填充菜单编辑器字段。
   */
  function renderMenuEditor() {
    menuTitleInput.value = project.menu.title || '';
    menuDescInput.value = project.menu.description || '';
    // 文件输入无法直接设置 value; optional preview could be added
  }

  /**
   * 保存菜单设置。
   */
  function saveMenu() {
    project.menu.title = menuTitleInput.value.trim();
    project.menu.description = menuDescInput.value.trim();
    // 更新项目封面显示
    updateProjectCover();
    alert('首页已保存。');
  }

  /**
   * 预览菜单界面。点击“开始游戏”后进入项目的起始章节。
   */
  function previewMenu() {
    // 确保存在起始章节
    if (!project.startChapterId) {
      alert('请先创建一个章节并添加起始节点。');
      return;
    }
    previewOverlay.classList.remove('hidden');
    // 设置预览容器大小并缩放
    if (previewScaleCleanup) {
      try { previewScaleCleanup(); } catch (err) {}
    }
    previewScaleCleanup = setupPreviewContainer();
    // 停止之前 BGM
    if (previewBgmAudio) {
      try { previewBgmAudio.pause(); } catch (err) {}
      previewBgmAudio = null;
    }
    // 设置背景或视频
    if (project.menu.background && typeof project.menu.background === 'string' && project.menu.background.startsWith('data:video')) {
      // 视频背景
      if (previewVideo) {
        previewVideo.src = project.menu.background;
        previewVideo.classList.remove('hidden');
        try { previewVideo.currentTime = 0; previewVideo.play(); } catch (err) {}
      }
      if (previewBackground) {
        previewBackground.style.display = 'none';
        previewBackground.style.backgroundImage = 'none';
      }
    } else {
      // 图片背景
      if (previewVideo) {
        try { previewVideo.pause(); } catch (err) {}
        previewVideo.src = '';
        previewVideo.classList.add('hidden');
      }
      if (previewBackground) {
        previewBackground.style.display = '';
        if (project.menu.background) {
          previewBackground.style.backgroundImage = `url('${project.menu.background}')`;
        } else {
          previewBackground.style.backgroundImage = 'none';
        }
      }
    }
    // 播放菜单 BGM
    if (project.menu.bgm) {
      previewBgmAudio = new Audio(project.menu.bgm);
      previewBgmAudio.loop = true;
      try { previewBgmAudio.play(); } catch (err) {}
    }
    // 显示菜单文本和按钮
    previewContent.innerHTML = '';
    const menuWrapper = document.createElement('div');
    menuWrapper.style.textAlign = 'center';
    // 取消过大的顶部外边距，使菜单内容垂直居中在预览容器中
    menuWrapper.style.marginTop = '0';
    if (project.menu.title) {
      const titleEl = document.createElement('h2');
      titleEl.textContent = project.menu.title;
      menuWrapper.appendChild(titleEl);
    }
    if (project.menu.description) {
      const descEl = document.createElement('p');
      descEl.textContent = project.menu.description;
      menuWrapper.appendChild(descEl);
    }
    const startBtn = document.createElement('button');
    startBtn.textContent = '开始游戏';
    startBtn.style.marginTop = '1rem';
    startBtn.onclick = (e) => {
      e.stopPropagation();
      // 停止菜单 BGM
      if (previewBgmAudio) {
        try { previewBgmAudio.pause(); } catch (err) {}
        previewBgmAudio = null;
      }
      // 进入起始章节
      previewContent.onclick = null;
      const chapterId = project.startChapterId;
      if (chapterId) {
        previewChapter(chapterId);
      }
    };
    menuWrapper.appendChild(startBtn);
    previewContent.appendChild(menuWrapper);
  }

  // ------------------ Settings (Resolution) handling ------------------
  /**
   * 打开游戏设置模态框，并填充当前分辨率。
   */
  function openSettingsModal() {
    if (resolutionWidthInput) {
      resolutionWidthInput.value = project.resolution && typeof project.resolution.width === 'number' ? project.resolution.width : '';
    }
    if (resolutionHeightInput) {
      resolutionHeightInput.value = project.resolution && typeof project.resolution.height === 'number' ? project.resolution.height : '';
    }
    if (settingsModal) settingsModal.classList.remove('hidden');
  }

  /**
   * 关闭游戏设置模态框。
   */
  function closeSettingsModal() {
    if (settingsModal) settingsModal.classList.add('hidden');
  }

  /**
   * 保存游戏分辨率设置，并更新项目数据。
   */
  function saveSettings() {
    if (!resolutionWidthInput || !resolutionHeightInput) {
      closeSettingsModal();
      return;
    }
    const w = parseInt(resolutionWidthInput.value, 10);
    const h = parseInt(resolutionHeightInput.value, 10);
    if (!project.resolution) project.resolution = { width: 1280, height: 720 };
    if (isFinite(w) && w > 0) {
      project.resolution.width = w;
    }
    if (isFinite(h) && h > 0) {
      project.resolution.height = h;
    }
    alert('游戏分辨率已更新。');
    closeSettingsModal();
  }

  // ------------------ Export functionality ------------------

  function exportProject() {
    const dataStr = JSON.stringify(project, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    // 将文件保存到项目目录下，方便统一管理
    const fileName = currentProjectName ? currentProjectName : 'galgame_project';
    a.download = 'projects/' + fileName + '.json';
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
    /* 游戏容器，控制固定分辨率并居中显示 */
    #gameContainer { position: relative; margin: 0 auto; overflow: hidden; }
    #gameBackground { position: absolute; top: 0; left: 0; width: 100%; height: 100%; background-size: cover; background-position: center; filter: blur(1px); z-index: -1; }
    /* 视频元素样式：覆盖整个游戏区域，位于背景图片之下 */
    #gameVideo { position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: cover; z-index: -2; display: none; }
    /* 角色立绘区域：左右站位 */
    #gameCharacters { position: absolute; bottom: 12%; left: 0; width: 100%; display: flex; justify-content: space-between; padding: 0 5%; pointer-events: none; }
    #gameCharacters img { max-height: 70vh; object-fit: contain; transition: opacity 0.3s; }
    #gameCharacters img.inactive { opacity: 0.4; filter: grayscale(50%); }
    /* 对话框：居中偏下显示，增大尺寸与字体 */
    #gameContent { position: absolute; bottom: 0; left: 50%; transform: translateX(-50%); width: 90%; padding: 2rem; margin-bottom: 2rem; min-height: 20vh; background: rgba(0, 0, 0, 0.6); border-radius: 8px; box-sizing: border-box; }
    .dialogue-text { font-size: 1.4rem; margin-bottom: 1rem; }
    .character-name { font-weight: bold; margin-right: 0.5rem; color: #ffeb3b; }
    .choice-buttons button { margin-right: 0.5rem; margin-top: 0.5rem; padding: 0.5rem 1rem; background: #f5a623; color: #fff; border: none; border-radius: 4px; cursor: pointer; }
    .choice-buttons button:hover { background: #f57c00; }
  </style>
</head>
  <body>
  <div id="gameContainer">
    <div id="gameBackground"></div>
    <!-- 当背景为视频时使用的元素 -->
    <video id="gameVideo" muted loop playsinline></video>
    <div id="gameCharacters"></div>
    <div id="gameContent"></div>
  </div>
  <script>
    const project = ${JSON.stringify(projectData, null, 2)};
    let currentChapterId = project.startChapterId;
    let currentNodeId = null;
    const backgroundEl = document.getElementById('gameBackground');
    const videoEl = document.getElementById('gameVideo');
    const contentEl = document.getElementById('gameContent');
    const charsEl = document.getElementById('gameCharacters');
    let bgmAudio = null;
    // 设置游戏容器尺寸并根据窗口大小缩放以适配屏幕
    const containerEl = document.getElementById('gameContainer');
    const resolution = project.resolution || { width: 1280, height: 720 };
    if (containerEl) {
      containerEl.style.width = resolution.width + 'px';
      containerEl.style.height = resolution.height + 'px';
      function adjustScale() {
        const scale = Math.min(window.innerWidth / resolution.width, window.innerHeight / resolution.height);
        containerEl.style.transform = 'scale(' + scale + ')';
        containerEl.style.transformOrigin = 'top left';
      }
      window.addEventListener('resize', adjustScale);
      adjustScale();
    }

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
      // 设置背景为章节开头背景或视频
      const introBg = chapter.intro && chapter.intro.background;
      if (introBg && introBg.startsWith('data:video')) {
        // 视频背景
        if (videoEl) {
          videoEl.src = introBg;
          videoEl.style.display = '';
          try { videoEl.currentTime = 0; videoEl.play(); } catch (err) {}
        }
        backgroundEl.style.backgroundImage = 'none';
      } else {
        // 图片背景
        if (videoEl) {
          try { videoEl.pause(); } catch (err) {}
          videoEl.src = '';
          videoEl.style.display = 'none';
        }
        backgroundEl.style.backgroundImage = introBg ? 'url(' + introBg + ')' : 'none';
      }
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
      // 更新背景（图片或视频）
      if (node.background && node.background.startsWith('data:video')) {
        if (videoEl) {
          videoEl.src = node.background;
          videoEl.style.display = '';
          // 根据节点的背景循环设置调整视频循环属性（默认循环）
          if (typeof node.backgroundLoop === 'boolean') {
            videoEl.loop = node.backgroundLoop;
          } else {
            videoEl.loop = true;
          }
          try { videoEl.currentTime = 0; videoEl.play(); } catch (err) {}
        }
        backgroundEl.style.backgroundImage = 'none';
      } else {
        if (videoEl) {
          try { videoEl.pause(); } catch (err) {}
          videoEl.src = '';
          videoEl.style.display = 'none';
        }
        backgroundEl.style.backgroundImage = node.background ? 'url(' + node.background + ')' : 'none';
      }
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

      // 过场动画处理：如果节点标记为过场动画，则在播放背景后自动跳转，隐藏对话和角色显示
      if (node.isCutscene) {
        // 清空对话内容并隐藏显示区域
        contentEl.innerHTML = '';
        contentEl.style.display = 'none';
        // 清空角色显示
        charsEl.innerHTML = '';
        // 决定下一个节点：取第一个选项的 next 字段（若存在）
        let nextNodeId = null;
        if (node.options && node.options.length > 0) {
          nextNodeId = node.options[0].next;
        }
        const proceed = () => {
          // 恢复对话显示区域
          contentEl.style.display = '';
          if (nextNodeId) {
            showNode(nextNodeId);
          } else {
            // 无后续节点，结束分支
            contentEl.innerHTML = '该分支结束。';
          }
        };
        if (node.background && node.background.startsWith('data:video') && videoEl) {
          if (node.cutsceneDuration && node.cutsceneDuration > 0) {
            setTimeout(() => {
              proceed();
            }, node.cutsceneDuration * 1000);
          } else {
            videoEl.onended = () => {
              proceed();
            };
          }
        } else {
          const dur = (node.cutsceneDuration && node.cutsceneDuration > 0) ? node.cutsceneDuration : 3;
          setTimeout(() => {
            proceed();
          }, dur * 1000);
        }
        return;
      }
      // 动态角色显示逻辑，支持指定左右站位、镜像和大小
      const charSlots = { left: null, right: null };
      const lastActive = {};
      const currentSprites = {};
      const currentProps = {};
      function assignCharacter(ch, pos) {
        // 如果已占用该角色，则无需重新分配
        if (charSlots.left === ch || charSlots.right === ch) return;
        if (pos === 'left' || pos === 'right') {
          // 指定站位：直接替换对应位置
          charSlots[pos] = ch;
          // 如果角色存在于另一个位置，则移除
          const other = pos === 'left' ? 'right' : 'left';
          if (charSlots[other] === ch) charSlots[other] = null;
          return;
        }
        // 未指定站位：动态分配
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
            // 根据角色属性设置镜像、大小、水平位移以及垂直位移
            const props = currentProps[chName] || {};
            const transforms = [];
            // 镜像
            if (props.mirror) transforms.push('scaleX(-1)');
            // 基础缩放：根据半身或全身确定基数
            const baseScale = props.size === 'half' ? 1.7 : 1.3;
            const scale = (typeof props.scale === 'number' ? props.scale : 100) / 100;
            const totalScale = baseScale * scale;
            transforms.push('scale(' + totalScale + ')');
            // 水平位移
            const offX = (typeof props.offsetX === 'number' ? props.offsetX : 0);
            if (offX) {
              transforms.push('translateX(' + offX + 'vmax)');
            }
            // 垂直位移：基础下移 + 用户自定义
            const baseY = props.size === 'half' ? 25 : 15;
            const offY = (typeof props.offsetY === 'number' ? props.offsetY : 0);
            transforms.push('translateY(' + (baseY + offY) + '%)');
            img.style.transform = transforms.join(' ');
            img.style.transformOrigin = 'bottom center';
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
            // 根据对话设置的站位、镜像和大小分配角色
            assignCharacter(dlg.character, dlg.position);
            currentSprites[dlg.character] = dlg.sprite;
            currentProps[dlg.character] = {
              mirror: dlg.mirror,
              size: dlg.size,
              offsetX: (typeof dlg.offsetX === 'number' ? dlg.offsetX : 0),
              scale: (typeof dlg.scale === 'number' ? dlg.scale : 100),
              offsetY: (typeof dlg.offsetY === 'number' ? dlg.offsetY : 0)
            };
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
    // Before exporting, copy project and set the start chapter's intro equal to menu settings
    const exportData = JSON.parse(JSON.stringify(project));
    const startCh = exportData.chapters.find(ch => ch.id === exportData.startChapterId);
    if (startCh) {
      if (!startCh.intro) startCh.intro = {};
      startCh.intro.title = exportData.menu.title;
      startCh.intro.description = exportData.menu.description;
      startCh.intro.background = exportData.menu.background;
      startCh.intro.bgm = exportData.menu.bgm;
    }
    const htmlContent = gameTemplate(exportData);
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

  /**
   * 导出项目中的所有文本为 CSV 文件，包括章节简介、节点标题、对话文本和选项文字。
   * 输出的列顺序：类型、章节标题、节点标题、角色名、立绘状态、文本内容。
   */
  function exportAllText() {
    const lines = [];
    // CSV 头
    lines.push(['类型', '章节', '节点', '角色', '立绘状态', '文本'].join(','));
    (project.chapters || []).forEach(ch => {
      // 章节标题及简介行
      const chTitle = ch.title || '';
      const chDesc = ch.desc || '';
      lines.push(['章节', escapeCsv(chTitle), '', '', '', escapeCsv(chDesc)].join(','));
      (ch.nodes || []).forEach(n => {
        const nTitle = n.title || '';
        // 节点行
        lines.push(['节点', escapeCsv(chTitle), escapeCsv(nTitle), '', '', ''].join(','));
        // 对话行
        (n.dialogues || []).forEach(d => {
          lines.push([
            '对话',
            escapeCsv(chTitle),
            escapeCsv(nTitle),
            escapeCsv(d.character || ''),
            escapeCsv(d.sprite || ''),
            escapeCsv(d.text || '')
          ].join(','));
        });
        // 选项行
        (n.options || []).forEach(opt => {
          lines.push([
            '选项',
            escapeCsv(chTitle),
            escapeCsv(nTitle),
            '', '',
            escapeCsv(opt.text || '')
          ].join(','));
        });
      });
    });
    const csvContent = lines.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'galgame_all_texts.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
  }

  // 简易 CSV 转义，确保字段中包含引号或逗号时被正确包裹
  function escapeCsv(val) {
    const s = String(val ?? '');
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  // ------------------ Event bindings ------------------

  addNodeBtn.addEventListener('click', addNode);
  exportProjectBtn.addEventListener('click', exportProject);
  startPreviewBtn.addEventListener('click', () => {
    if (!project.startChapterId) {
      alert('还没有任何章节。');
    } else {
      previewMenu();
    }
  });
  exportGameBtn.addEventListener('click', exportGameHtml);
  // 绑定导出全部文本按钮
  if (exportAllTextBtn) {
    exportAllTextBtn.addEventListener('click', exportAllText);
  }

  // 退出预览按钮：返回编辑器
  if (exitPreviewBtn) {
    exitPreviewBtn.addEventListener('click', () => {
      hidePreview();
    });
  }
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

  // 新增：角色库关闭按钮绑定
  if (closeLibraryBtn) {
    closeLibraryBtn.addEventListener('click', () => {
      closeCharacterLibrary();
    });
  }

  // 新增：过场动画切换时显示/隐藏额外设置
  if (cutsceneCheckbox && cutsceneSettingsEl) {
    const updateCutsceneDisplay = () => {
      cutsceneSettingsEl.style.display = cutsceneCheckbox.checked ? '' : 'none';
    };
    cutsceneCheckbox.addEventListener('change', updateCutsceneDisplay);
    // 初始状态
    updateCutsceneDisplay();
  }

  // 游戏设置按钮事件绑定
  if (settingsBtn) {
    settingsBtn.addEventListener('click', openSettingsModal);
  }
  if (saveSettingsBtn) {
    saveSettingsBtn.addEventListener('click', saveSettings);
  }
  // 点击模态框遮罩关闭设置面板
  if (settingsModal) {
    const backdrop = settingsModal.querySelector('.modal-backdrop');
    if (backdrop) {
      backdrop.addEventListener('click', closeSettingsModal);
    }
  }

  /**
   * 保存当前工程为 JSON 文件。用户可以选择保存路径，建议保存到 projects 目录中。
   */
  function saveProject() {
    // 如果已有工程名称，则保存到本地存储
    if (currentProjectName) {
      // 已有项目名称，更新名称列表并保存工程
      try {
        // 更新项目列表（仍存于 localStorage，因其较小）
        const namesStr = localStorage.getItem('project_names');
        let names;
        if (namesStr) {
          try { names = JSON.parse(namesStr); } catch (err) { names = []; }
        } else {
          names = [];
        }
        if (!Array.isArray(names)) names = [];
        if (!names.includes(currentProjectName)) {
          names.push(currentProjectName);
          localStorage.setItem('project_names', JSON.stringify(names));
        }
        // 将工程数据保存到 IndexedDB
        saveProjectToDB(currentProjectName, project).then(() => {
          alert('工程已保存。');
        }).catch((err) => {
          console.error('保存工程到 IndexedDB 失败：', err);
          // 回退到 localStorage 尝试保存
          try {
            localStorage.setItem('project_' + currentProjectName, JSON.stringify(project));
            alert('工程已保存到本地存储。');
          } catch (err2) {
            console.error('保存工程到本地存储也失败：', err2);
            alert('保存工程失败，请检查浏览器设置。');
          }
        });
      } catch (err) {
        console.error('保存工程过程中发生错误：', err);
        alert('保存工程失败，请检查浏览器设置。');
      }
    } else {
      // 如果没有工程名称，提示用户输入并保存
      let name = prompt('请输入工程名称', 'my_project');
      if (!name) return;
      name = name.trim();
      if (!name) return;
      currentProjectName = name;
      try {
        // 更新项目列表
        const namesStr = localStorage.getItem('project_names');
        let names;
        if (namesStr) {
          try { names = JSON.parse(namesStr); } catch (err) { names = []; }
        } else {
          names = [];
        }
        if (!Array.isArray(names)) names = [];
        if (!names.includes(currentProjectName)) {
          names.push(currentProjectName);
          localStorage.setItem('project_names', JSON.stringify(names));
        }
        // 存储项目
        localStorage.setItem('project_' + currentProjectName, JSON.stringify(project));
        alert('工程已保存到本地存储。');
      } catch (err) {
        console.error('保存工程失败：', err);
        alert('保存工程失败，请检查浏览器设置。');
      }
    }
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
        // 导入菜单设置和分辨率，如果存在
        project.menu = data.menu || project.menu;
        if (data.resolution && typeof data.resolution.width === 'number' && typeof data.resolution.height === 'number') {
          project.resolution = { width: data.resolution.width, height: data.resolution.height };
        } else if (!project.resolution) {
          project.resolution = { width: 1280, height: 720 };
        }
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

  // 菜单事件绑定
  if (menuSettingsBtn) menuSettingsBtn.addEventListener('click', openMenuEditorModal);
  // 旧的菜单编辑按钮在界面中已不再使用，但保持事件绑定以向下兼容
  if (saveMenuBtn) saveMenuBtn.addEventListener('click', saveMenu);
  if (previewMenuBtn) previewMenuBtn.addEventListener('click', previewMenu);
  // 新模态框的菜单按钮绑定
  if (saveMenuModalBtn) saveMenuModalBtn.addEventListener('click', saveMenuFromModal);
  if (previewMenuModalBtn) previewMenuModalBtn.addEventListener('click', previewMenuFromModal);

  // 保存/导入工程事件绑定
  if (saveProjectBtn) {
    saveProjectBtn.addEventListener('click', saveProject);
  }

  // 查看工程目录事件绑定：弹出当前工程目录或尝试打开目录
  if (openProjectDirBtn) {
    openProjectDirBtn.addEventListener('click', () => {
      if (!currentProjectName) {
        alert('当前没有打开任何工程。');
        return;
      }
      // 如果项目未指定目录，则提示用户
      const dirName = project.directory || currentProjectName;
      const basePath = 'projects/' + dirName;
      // 提示路径，并尝试在新窗口打开目录（某些浏览器可能无法加载目录）
      const message = '当前工程目录：' + basePath + '\n该路径位于工具的 projects 文件夹下。';
      alert(message);
      try {
        window.open(basePath, '_blank');
      } catch (err) {
        // ignore open errors
      }
    });
  }

  // 返回项目管理事件绑定
  if (backToMenuEl) {
    backToMenuEl.addEventListener('click', () => {
      // 直接跳转到项目管理页面。请在返回前使用“保存工程”按钮保存您的修改。
      window.location.href = 'menu.html';
    });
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

  // 自动保存：每 30 秒自动保存一次当前工程，并在页面关闭前保存。此功能不会弹出提示。
  try {
    setInterval(autoSaveProject, 30000);
    window.addEventListener('beforeunload', autoSaveProject);
  } catch (err) {
    console.warn('自动保存设置失败', err);
  }

  // 初始化：如果从本地加载项目，则渲染章节列表并选中起始章节；
  // 否则，如没有任何章节则自动添加一个空章节。
  if (loadedFromStorage) {
    renderChapterList();
    if (project.startChapterId) {
      selectChapter(project.startChapterId);
    } else if (project.chapters.length > 0) {
      selectChapter(project.chapters[0].id);
    } else {
      // 未加载到任何章节，则添加一个默认章节供编辑
      addChapter();
    }
  } else {
    if (project.chapters.length === 0) {
      addChapter();
    }
  }

  // 尝试从 IndexedDB 读取当前项目并覆盖本地数据（如果尚未加载或数据为空）。
  if (currentProjectName) {
    loadProjectFromDB(currentProjectName).then((data) => {
      if (data) {
        // 将数据库中的数据合并到现有项目
        project.chapters = Array.isArray(data.chapters) ? data.chapters : [];
        project.startChapterId = data.startChapterId || (project.chapters[0] ? project.chapters[0].id : project.startChapterId);
        project.characterLibrary = Array.isArray(data.characterLibrary) ? data.characterLibrary : project.characterLibrary;
        project.menu = data.menu || project.menu;
        if (data.resolution && typeof data.resolution.width === 'number' && typeof data.resolution.height === 'number') {
          project.resolution = { width: data.resolution.width, height: data.resolution.height };
        }
        if (data.directory) project.directory = data.directory;
        if (data.folders) project.folders = Object.assign({}, project.folders, data.folders);
        loadedFromStorage = true;
        // 更新项目封面
        updateProjectCover();
        // 更新界面：渲染章节列表并选中起始章节
        renderChapterList();
        if (project.startChapterId) {
          selectChapter(project.startChapterId);
        } else if (project.chapters.length > 0) {
          selectChapter(project.chapters[0].id);
        }
      }
    }).catch((err) => {
      console.error('从 IndexedDB 加载项目失败：', err);
    });
  }
})();