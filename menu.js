// Galgame 项目管理脚本
// 这个脚本负责列出现有项目、新建项目并跳转到编辑器页面。

(() => {
  const newProjectBtn = document.getElementById('newProjectBtn');
  const projectListEl = document.getElementById('projectList');

  /**
   * ==== IndexedDB 支持 ====
   *
   * 项目管理页面也需要删除 IndexedDB 中的项目数据。此处
   * 引入与编辑器相同的初始化和删除逻辑。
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

  /**
   * 读取本地存储中的项目名称列表。
   * 返回数组，如果没有存储，则返回空数组。
   */
  function getProjectNames() {
    try {
      const raw = localStorage.getItem('project_names');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (err) {
      console.error('Failed to parse project_names', err);
    }
    return [];
  }

  /**
   * 保存项目名称列表到本地存储。
   * @param {string[]} names 项目名称数组
   */
  function saveProjectNames(names) {
    try {
      localStorage.setItem('project_names', JSON.stringify(names));
    } catch (err) {
      console.error('Failed to save project_names', err);
    }
  }

  /**
   * 渲染项目列表。
   */
  function renderProjectList() {
    const names = getProjectNames();
    projectListEl.innerHTML = '';
    if (names.length === 0) {
      const emptyItem = document.createElement('li');
      emptyItem.textContent = '暂无项目，请点击“新建项目”创建一个';
      emptyItem.style.color = '#666';
      projectListEl.appendChild(emptyItem);
      return;
    }
    names.forEach(name => {
      const li = document.createElement('li');
      // 名称区域
      const span = document.createElement('span');
      span.textContent = name;
      span.style.flex = '1';
      span.style.cursor = 'pointer';
      span.onclick = () => {
        const url = new URL('index.html', window.location.href);
        url.searchParams.set('project', encodeURIComponent(name));
        window.location.href = url.toString();
      };
      li.appendChild(span);
      // 删除按钮
      const delBtn = document.createElement('button');
      delBtn.textContent = '删除';
      delBtn.className = 'delete-btn';
      delBtn.onclick = (e) => {
        e.stopPropagation();
        deleteProject(name);
      };
      li.appendChild(delBtn);
      projectListEl.appendChild(li);
    });
  }

  /**
   * 创建一个新的项目并保存到本地存储。
   */
  function createNewProject() {
    const name = prompt('请输入新项目名称');
    if (!name) return;
    const names = getProjectNames();
    if (names.includes(name)) {
      const overwrite = confirm('同名项目已存在，是否覆盖？');
      if (!overwrite) return;
    } else {
      names.push(name);
      saveProjectNames(names);
    }
    // 创建默认项目数据结构
    const defaultProject = {
      chapters: [],
      startChapterId: null,
      characterLibrary: [],
      menu: {
        title: '',
        description: '',
        background: '',
        bgm: '',
      },
      resolution: {
        width: 1280,
        height: 720,
      },
    };
    // 询问用户为工程选择一个存储目录名，默认使用项目名称
    let dirName = prompt('请输入工程的文件夹名称', name);
    if (!dirName || !dirName.trim()) {
      dirName = name;
    }
    defaultProject.directory = dirName.trim();
    // 预定义项目的内部分类目录，用于后续导出时创建
    defaultProject.folders = {
      images: 'images',
      videos: 'videos',
      bgm: 'bgm',
      scripts: 'scripts',
      others: 'others'
    };
    try {
      localStorage.setItem('project_' + name, JSON.stringify(defaultProject));
    } catch (err) {
      alert('保存项目失败：可能超过本地存储限制');
      console.error(err);
      return;
    }
    // 重渲染列表
    renderProjectList();
    // 自动跳转到编辑器
    const url = new URL('index.html', window.location.href);
    url.searchParams.set('project', encodeURIComponent(name));
    window.location.href = url.toString();
  }

  /**
   * 删除指定名称的项目，包括本地存储和 IndexedDB 条目。
   * @param {string} name
   */
  function deleteProject(name) {
    if (!name) return;
    const confirmDelete = confirm('确认删除项目 "' + name + '"? 删除后将无法恢复。');
    if (!confirmDelete) return;
    // 移除名称列表
    const names = getProjectNames().filter(n => n !== name);
    saveProjectNames(names);
    // 移除 localStorage 中的项目数据（如有）
    try {
      localStorage.removeItem('project_' + name);
    } catch (err) {
      console.warn('删除 localStorage 项目失败', err);
    }
    // 移除 IndexedDB 中的数据
    deleteProjectFromDB(name).catch(() => {});
    // 重新渲染列表
    renderProjectList();
  }

  if (newProjectBtn) {
    newProjectBtn.addEventListener('click', createNewProject);
  }

  // 初始化
  renderProjectList();
})();