// LitReader 内容脚本
(function() {
  'use strict';

  // 注入动画样式
  var style = document.createElement('style');
  style.textContent = '@keyframes lr-bounce{0%,80%,100%{transform:scale(0)}40%{transform:scale(1)}}';
  document.head.appendChild(style);

  var TEMPLATES = [
    { name: '摘要', prompt: '请用简洁的语言总结这篇论文的核心观点、主要发现和研究结论，不超过200字。' },
    { name: '创新点', prompt: '请分析这篇论文的创新点在哪里，与已有研究相比有什么突破或改进？' },
    { name: '研究方法', prompt: '请详细说明这篇论文使用的研究方法，实验设计是怎样的？' },
    { name: '实验设计', prompt: '请描述论文中的实验设计，包括样本量、实验组设置、评估指标等。' },
    { name: '论文润色', prompt: '请帮我润色这段学术文本，使其表达更专业、流畅、准确。' },
    { name: '中文翻译', prompt: '请将这段英文内容翻译成流畅的中文，保持学术风格。' },
    { name: '关键问题', prompt: '论文试图解决什么问题？这个问题的重要性在哪里？' },
    { name: '局限性', prompt: '请分析这篇论文可能存在的局限性或不足之处。' }
  ];

  var panelVisible = false;
  var fab = null;

  function init() {
    console.log('[LitReader] 初始化');
    createFab();
    bindMessages();
  }

  function createFab() {
    if (document.getElementById('litreader-fab')) return;

    fab = document.createElement('button');
    fab.id = 'litreader-fab';
    fab.innerHTML = '📚';
    fab.title = 'LitReader - 文献智能阅读助手';
    fab.style.cssText = [
      'position:fixed',
      'z-index:2147483647',
      'width:56px',
      'height:56px',
      'border-radius:50%',
      'background:linear-gradient(135deg,#667eea,#764ba2)',
      'border:none',
      'cursor:pointer',
      'font-size:24px',
      'right:20px',
      'bottom:20px',
      'box-shadow:0 4px 15px rgba(102,126,234,0.4)',
      'opacity:1',
      'visibility:visible'
    ].join('!important;') + '!important';

    fab.addEventListener('click', togglePanel);
    document.body.appendChild(fab);
    console.log('[LitReader] 浮动按钮已创建');
  }

  function togglePanel() {
    panelVisible = !panelVisible;
    if (panelVisible) {
      openPanel();
    } else {
      closePanel();
    }
  }

  function openPanel() {
    if (fab) fab.innerHTML = '✕';

    var panel = document.getElementById('litreader-panel');
    if (!panel) {
      panel = createPanel();
    }
    panel.style.display = 'flex';
    loadModels();
  }

  function closePanel() {
    panelVisible = false;
    if (fab) fab.innerHTML = '📚';

    var panel = document.getElementById('litreader-panel');
    if (panel) panel.style.display = 'none';
  }

  function createPanel() {
    var panel = document.createElement('div');
    panel.id = 'litreader-panel';

    var templateBtns = TEMPLATES.map(function(t) {
      return '<button data-prompt="' + escapeHtml(t.prompt) + '" style="flex-shrink:0;padding:6px 12px;background:#f0f0f0;border:none;border-radius:16px;font-size:12px;cursor:pointer;white-space:nowrap;">' + t.name + '</button>';
    }).join('');

    panel.innerHTML = '<div style="position:fixed!important;z-index:2147483647!important;top:0!important;right:0!important;width:420px!important;height:100vh!important;background:white!important;box-shadow:-5px 0 30px rgba(0,0,0,0.15)!important;display:flex;flex-direction:column;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif!important">' +

      // 头部
      '<div style="padding:16px 20px;background:linear-gradient(135deg,#667eea,#764ba2);color:white;display:flex;align-items:center;justify-content:space-between">' +
        '<span style="font-size:18px;font-weight:600">📚 LitReader</span>' +
        '<div style="display:flex;gap:8px;align-items:center">' +
          '<select id="lr-model" style="padding:6px 10px;border-radius:6px;border:1px solid rgba(255,255,255,0.3);background:rgba(255,255,255,0.1);color:white;font-size:13px;cursor:pointer"><option value="">请先配置API</option></select>' +
          '<button id="lr-settings" style="background:rgba(255,255,255,0.2);border:none;border-radius:6px;padding:6px 10px;cursor:pointer;color:white;font-size:14px" title="设置">⚙️</button>' +
          '<button id="lr-close" style="background:rgba(255,255,255,0.2);border:none;border-radius:6px;padding:6px 10px;cursor:pointer;color:white;font-size:14px">✕</button>' +
        '</div>' +
      '</div>' +

      // 消息区
      '<div id="lr-messages" style="flex:1;overflow-y:auto;padding:16px;background:#f5f7fa">' +
        '<div id="lr-empty-state" style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;color:#888;text-align:center">' +
          '<div style="font-size:48px;opacity:0.5;margin-bottom:16px">📄</div>' +
          '<div style="font-size:16px;font-weight:500;color:#555;margin-bottom:8px">开始阅读分析</div>' +
          '<div style="font-size:13px;color:#999">输入问题开始分析论文</div>' +
        '</div>' +
      '</div>' +

      // 输入区
      '<div style="padding:16px;background:white;border-top:1px solid #eee">' +
        '<div id="lr-templates" style="display:flex;gap:8px;overflow-x:auto;padding-bottom:12px;margin-bottom:12px">' +
          templateBtns +
        '</div>' +
        '<div style="display:flex;gap:8px;align-items:flex-end">' +
          '<textarea id="lr-input" placeholder="输入问题..." rows="1" style="flex:1;padding:12px;border:1px solid #ddd;border-radius:12px;font-size:14px;resize:none;min-height:44px;max-height:120px;font-family:inherit;outline:none"></textarea>' +
          '<button id="lr-send" style="width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,#667eea,#764ba2);border:none;cursor:pointer;font-size:18px;color:white">➤</button>' +
        '</div>' +
      '</div>' +

    '</div>';

    document.body.appendChild(panel);

    // 绑定事件
    document.getElementById('lr-close').onclick = closePanel;
    document.getElementById('lr-settings').onclick = showSettings;
    document.getElementById('lr-send').onclick = function() {
      var input = document.getElementById('lr-input');
      sendMessage(input.value);
      input.value = '';
    };
    document.getElementById('lr-input').onkeydown = function(e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        var input = document.getElementById('lr-input');
        sendMessage(input.value);
        input.value = '';
      }
    };

    // 模板事件
    var btns = document.querySelectorAll('#lr-templates button');
    for (var i = 0; i < btns.length; i++) {
      btns[i].onclick = function() {
        sendMessage(this.getAttribute('data-prompt'));
      };
    }

    return panel;
  }

  // 显示设置弹窗
  function showSettings() {
    var modal = document.getElementById('lr-settings-modal');
    if (modal) {
      modal.style.display = 'flex';
      loadSettingsData();
      return;
    }

    modal = document.createElement('div');
    modal.id = 'lr-settings-modal';
    modal.innerHTML = '<div style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:2147483648;display:flex;align-items:center;justify-content:center">' +
      '<div style="background:white;border-radius:12px;width:90%;max-width:450px;max-height:90vh;overflow:auto">' +
        '<div style="padding:16px 20px;background:linear-gradient(135deg,#667eea,#764ba2);color:white;display:flex;align-items:center;justify-content:space-between;border-radius:12px 12px 0 0">' +
          '<span style="font-size:18px;font-weight:600">⚙️ API 配置</span>' +
          '<button id="lr-settings-close" style="background:rgba(255,255,255,0.2);border:none;border-radius:6px;padding:6px 12px;cursor:pointer;color:white;font-size:14px">✕</button>' +
        '</div>' +
        '<div style="padding:20px">' +
          '<div style="margin-bottom:20px">' +
            '<h3 style="font-size:14px;color:#333;margin:0 0 12px">API 配置列表</h3>' +
            '<div id="lr-api-list" style="margin-bottom:12px"></div>' +
            '<button id="lr-add-api" style="padding:8px 16px;background:#f0f0f0;border:none;border-radius:8px;cursor:pointer;font-size:14px">+ 添加新 API</button>' +
          '</div>' +
          '<div id="lr-api-form" style="display:none">' +
            '<h3 style="font-size:14px;color:#333;margin:0 0 12px">新建 API 配置</h3>' +
            '<div style="margin-bottom:12px">' +
              '<label style="display:block;font-size:13px;color:#555;margin-bottom:6px">名称</label>' +
              '<input id="lr-api-name" type="text" placeholder="例如：MiniMax" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;font-size:14px;box-sizing:border-box">' +
            '</div>' +
            '<div style="margin-bottom:12px">' +
              '<label style="display:block;font-size:13px;color:#555;margin-bottom:6px">类型</label>' +
              '<select id="lr-api-provider" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;font-size:14px;box-sizing:border-box">' +
                '<option value="minimax">MiniMax (海螺)</option>' +
                '<option value="claude">Claude (Anthropic)</option>' +
                '<option value="openai">OpenAI</option>' +
                '<option value="zhipu">智谱 GLM</option>' +
                '<option value="qwen">阿里 通义千问</option>' +
                '<option value="deepseek">DeepSeek</option>' +
                '<option value="custom">自定义 API</option>' +
              '</select>' +
            '</div>' +
            '<div style="margin-bottom:12px">' +
              '<label style="display:block;font-size:13px;color:#555;margin-bottom:6px">API Endpoint <span style="font-size:11px;color:#888">(API 地址)</span></label>' +
              '<input id="lr-api-endpoint" type="text" placeholder="https://api.xxx.com/v1" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;font-size:14px;box-sizing:border-box">' +
            '</div>' +
            '<div style="margin-bottom:12px">' +
              '<label style="display:block;font-size:13px;color:#555;margin-bottom:6px">API Key <span style="font-size:11px;color:#888">(Token)</span></label>' +
              '<input id="lr-api-key" type="password" placeholder="sk-..." style="width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;font-size:14px;box-sizing:border-box">' +
            '</div>' +
            '<div style="margin-bottom:12px">' +
              '<label style="display:block;font-size:13px;color:#555;margin-bottom:6px">模型</label>' +
              '<input id="lr-api-model" type="text" placeholder="如 MiniMax-M2.7 或 claude-sonnet-4" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;font-size:14px;box-sizing:border-box">' +
            '</div>' +
            '<div style="margin-bottom:16px">' +
              '<label style="display:flex;align-items:center;gap:8px;cursor:pointer">' +
                '<input id="lr-api-default" type="checkbox">' +
                '<span style="font-size:13px;color:#555">设为默认</span>' +
              '</label>' +
            '</div>' +
            '<div style="display:flex;gap:8px;justify-content:flex-end">' +
              '<button id="lr-api-cancel" style="padding:10px 16px;background:#f0f0f0;border:none;border-radius:8px;cursor:pointer;font-size:14px">取消</button>' +
              '<button id="lr-api-save" style="padding:10px 16px;background:linear-gradient(135deg,#667eea,#764ba2);border:none;border-radius:8px;cursor:pointer;font-size:14px;color:white">保存</button>' +
            '</div>' +
          '</div>' +
          '<div style="margin-top:20px;padding:16px;background:#f8f9fa;border-radius:8px">' +
            '<h4 style="font-size:13px;color:#555;margin:0 0 8px">获取 API Key</h4>' +
            '<p style="font-size:12px;color:#888;margin:0;line-height:1.8">' +
              '<b>Claude:</b> <a href="https://console.anthropic.com/" target="_blank" style="color:#667eea">console.anthropic.com</a><br>' +
              '<b>OpenAI:</b> <a href="https://platform.openai.com/api-keys" target="_blank" style="color:#667eea">platform.openai.com</a><br>' +
              '<b>MiniMax:</b> <a href="https://www.minimaxi.com/" target="_blank" style="color:#667eea">minimaxi.com</a><br>' +
              '<b>智谱 GLM:</b> <a href="https://open.bigmodel.cn/" target="_blank" style="color:#667eea">open.bigmodel.cn</a><br>' +
              '<b>通义千问:</b> <a href="https://dashscope.console.aliyun.com/" target="_blank" style="color:#667eea">dashscope.aliyun.com</a><br>' +
              '<b>DeepSeek:</b> <a href="https://platform.deepseek.com/" target="_blank" style="color:#667eea">platform.deepseek.com</a>' +
            '</p>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';

    document.body.appendChild(modal);

    // 绑定设置弹窗事件
    document.getElementById('lr-settings-close').onclick = function() {
      modal.style.display = 'none';
    };
    modal.onclick = function(e) {
      if (e.target === modal) modal.style.display = 'none';
    };

    document.getElementById('lr-add-api').onclick = function() {
      var form = document.getElementById('lr-api-form');
      form.style.display = form.style.display === 'none' ? 'block' : 'none';
    };

    document.getElementById('lr-api-cancel').onclick = function() {
      document.getElementById('lr-api-form').style.display = 'none';
      clearForm();
    };

    document.getElementById('lr-api-save').onclick = saveApiConfig;

    loadSettingsData();
  }

  function loadSettingsData() {
    chrome.runtime.sendMessage({ type: 'get-api-configs' }, function(response) {
      var list = document.getElementById('lr-api-list');
      if (!list) return;

      if (response && response.success && response.data && response.data.length > 0) {
        list.innerHTML = response.data.map(function(c) {
          var isSet = c.apiKey && c.apiKey.length > 0;
          return '<div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:#f8f9fa;border-radius:8px;margin-bottom:8px">' +
            '<div>' +
              '<div style="font-weight:500;font-size:14px;color:#333">' + escapeHtml(c.name) + '</div>' +
              '<div style="font-size:12px;color:#888">' + (isSet ? '✅ 已配置' : '⚠️ 未配置 API Key') + '</div>' +
            '</div>' +
            '<div style="display:flex;gap:8px;align-items:center">' +
              (c.isDefault ? '<span style="font-size:11px;padding:2px 8px;background:#667eea;color:white;border-radius:4px">默认</span>' : '') +
              '<button data-id="' + c.id + '" class="lr-delete-api" style="padding:4px 8px;background:#ffe0e0;color:#c00;border:none;border-radius:4px;cursor:pointer;font-size:12px">删除</button>' +
            '</div>' +
          '</div>';
        }).join('');

        // 删除按钮
        var deleteBtns = list.querySelectorAll('.lr-delete-api');
        for (var i = 0; i < deleteBtns.length; i++) {
          deleteBtns[i].onclick = function() {
            var id = this.getAttribute('data-id');
            deleteApiConfig(id);
          };
        }
      } else {
        list.innerHTML = '<div style="text-align:center;padding:20px;color:#888;font-size:13px">暂无 API 配置，请添加</div>';
      }
    });
  }

  function clearForm() {
    document.getElementById('lr-api-name').value = '';
    document.getElementById('lr-api-provider').value = 'minimax';
    document.getElementById('lr-api-endpoint').value = '';
    document.getElementById('lr-api-key').value = '';
    document.getElementById('lr-api-model').value = '';
    document.getElementById('lr-api-default').checked = false;
  }

  function saveApiConfig() {
    var name = document.getElementById('lr-api-name').value.trim();
    var provider = document.getElementById('lr-api-provider').value;
    var endpoint = document.getElementById('lr-api-endpoint').value.trim();
    var apiKey = document.getElementById('lr-api-key').value.trim();
    var model = document.getElementById('lr-api-model').value.trim();
    var isDefault = document.getElementById('lr-api-default').checked;

    if (!name) {
      alert('请输入名称');
      return;
    }
    if (!apiKey) {
      alert('请输入 API Key');
      return;
    }

    var config = {
      id: provider + '-' + Date.now(),
      name: name,
      provider: provider,
      apiEndpoint: endpoint,
      apiKey: apiKey,
      model: model,
      isDefault: isDefault
    };

    chrome.runtime.sendMessage({
      type: 'save-api-config',
      config: config
    }, function(response) {
      if (response && response.success) {
        document.getElementById('lr-api-form').style.display = 'none';
        clearForm();
        loadSettingsData();
        loadModels();
        alert('保存成功！');
      } else {
        alert('保存失败');
      }
    });
  }

  function deleteApiConfig(id) {
    if (!confirm('确定要删除这个 API 配置吗？')) return;

    chrome.runtime.sendMessage({
      type: 'delete-api-config',
      configId: id
    }, function(response) {
      if (response && response.success) {
        loadSettingsData();
        loadModels();
      }
    });
  }

  function loadModels() {
    var select = document.getElementById('lr-model');
    if (!select) return;

    chrome.runtime.sendMessage({ type: 'get-api-configs' }, function(response) {
      if (response && response.success && response.data && response.data.length > 0) {
        var hasValid = response.data.some(function(c) { return c.apiKey && c.apiKey.length > 0; });
        if (hasValid) {
          select.innerHTML = response.data.map(function(c) {
            return '<option value="' + c.id + '">' + c.name + (c.isDefault ? ' ★' : '') + '</option>';
          }).join('');
        } else {
          select.innerHTML = '<option value="">请先配置 API</option>';
        }
      }
    });
  }

  function sendMessage(content) {
    if (!content || !content.trim()) return;

    var messages = document.getElementById('lr-messages');
    var input = document.getElementById('lr-input');
    var sendBtn = document.getElementById('lr-send');

    // 清除空状态
    var empty = document.getElementById('lr-empty-state');
    if (empty) empty.style.display = 'none';

    // 用户消息
    var userDiv = document.createElement('div');
    userDiv.style.marginBottom = '16px';
    userDiv.innerHTML = '<div style="background:white;border-radius:16px 16px 4px 16px;padding:12px 16px;margin-left:40px;box-shadow:0 2px 8px rgba(0,0,0,0.05);line-height:1.6;word-break:break-word">' + escapeHtml(content) + '</div>';
    messages.appendChild(userDiv);

    // 创建 AI 回复容器
    var aiDiv = document.createElement('div');
    aiDiv.style.marginBottom = '16px';
    var aiContent = document.createElement('div');
    aiContent.style.cssText = 'background:white;border-radius:16px 16px 16px 4px;padding:12px 16px;margin-right:40px;box-shadow:0 2px 8px rgba(0,0,0,0.05);line-height:1.6;white-space:pre-wrap;word-break:break-word';
    aiDiv.appendChild(aiContent);

    // 加载动画
    var loading = document.createElement('div');
    loading.id = 'lr-loading';
    loading.innerHTML = '<div style="display:flex;align-items:center;gap:8px;padding:12px 0"><div style="display:flex;gap:4px"><div style="width:8px;height:8px;background:#667eea;border-radius:50%;animation:lr-bounce 1.4s infinite ease-in-out"></div><div style="width:8px;height:8px;background:#667eea;border-radius:50%;animation:lr-bounce 1.4s infinite ease-in-out 0.16s"></div><div style="width:8px;height:8px;background:#667eea;border-radius:50%;animation:lr-bounce 1.4s infinite ease-in-out 0.32s"></div></div><span style="font-size:13px;color:#888">正在思考...</span></div>';
    aiContent.appendChild(loading);
    messages.appendChild(aiDiv);
    messages.scrollTop = messages.scrollHeight;

    if (input) input.disabled = true;
    if (sendBtn) sendBtn.disabled = true;

    var modelId = document.getElementById('lr-model') ? document.getElementById('lr-model').value : '';

    chrome.runtime.sendMessage({
      type: 'send-message',
      content: content,
      modelId: modelId,
      context: { type: 'fulltext', text: '' }
    }, function(response) {
      loading.remove();

      if (response && response.success && response.data) {
        var text = response.data.content || '收到回复';
        // 打字机效果
        typeWriter(aiContent, text, 0);
      } else {
        var err = (response && response.error) ? response.error : '发生错误';
        aiContent.innerHTML = '<span style="color:#c00">❌ ' + escapeHtml(err) + '</span>';
      }

      messages.scrollTop = messages.scrollHeight;

      if (input) input.disabled = false;
      if (sendBtn) sendBtn.disabled = false;
    });
  }

  // 打字机效果
  function typeWriter(element, text, index) {
    if (index < text.length) {
      element.innerHTML = escapeHtml(text.substring(0, index + 1));
      var messages = document.getElementById('lr-messages');
      messages.scrollTop = messages.scrollHeight;
      setTimeout(function() {
        typeWriter(element, text, index + 1);
      }, 15);
    }
  }

  function escapeHtml(str) {
    if (!str) return '';
    var div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function bindMessages() {
    chrome.runtime.onMessage.addListener(function(msg, sender, sendResponse) {
      if (msg.type === 'open-panel-with-prompt' && msg.prompt) {
        openPanel();
        setTimeout(function() {
          var inp = document.getElementById('lr-input');
          if (inp) {
            inp.value = msg.prompt;
            sendMessage(msg.prompt);
          }
        }, 100);
      }
      sendResponse({ success: true });
    });
  }

  // 启动
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
