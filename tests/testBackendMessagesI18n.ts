/**
 * Cobre a tradução multilíngue de mensagens do backend (BACKEND_MESSAGE_I18N) e o
 * contrato de notificação única por instalação (sem toast duplicado junto ao card de fila).
 */
import fs from "fs";
import path from "path";
import ts from "typescript";
import { translateBackendMessage, DICTIONARIES, SUPPORTED_LANGS, type Lang } from "../src/i18n";

let ok = 0;
let fail = 0;
function check(label: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) { ok++; console.log("  ok   " + label); }
  else { fail++; console.log("  FAIL " + label + "\n    esperado " + JSON.stringify(want) + "\n    obtido   " + JSON.stringify(got)); }
}

const CASES: { sample: string; zh: string }[] = [
  {
    "sample": "No SPT instance configured.",
    "zh": "未配置 SPT 实例。"
  },
  {
    "sample": "Cancelled.",
    "zh": "已取消。"
  },
  {
    "sample": "Folder opened.",
    "zh": "已打开文件夹。"
  },
  {
    "sample": "Name restored to original.",
    "zh": "名称已恢复为原名。"
  },
  {
    "sample": "Name updated.",
    "zh": "名称已更新。"
  },
  {
    "sample": "Unusual file structure: found no DLL, package.json, or user/BepInEx folder.",
    "zh": "压缩包结构异常：未找到 DLL、package.json 或 user/BepInEx 文件夹。"
  },
  {
    "sample": "Mod installed and verified (full structure detected).",
    "zh": "模组已安装并验证（检测到完整目录结构）。"
  },
  {
    "sample": "Invalid temporary path.",
    "zh": "临时路径无效。"
  },
  {
    "sample": "The temporary extraction no longer exists. Try installing the file again.",
    "zh": "临时解压目录已不存在，请重新安装该文件。"
  },
  {
    "sample": "Installation cancelled.",
    "zh": "安装已取消。"
  },
  {
    "sample": "This item is one of SPT's own files (not a mod) and can't be toggled.",
    "zh": "此项目是 SPT 自身文件（不是模组），无法启用或禁用。"
  },
  {
    "sample": "This item is one of SPT's own files (not a mod) and can't be removed by the Manager.",
    "zh": "此项目是 SPT 自身文件（不是模组），管理器无法移除它。"
  },
  {
    "sample": "Mod disabled.",
    "zh": "模组已禁用。"
  },
  {
    "sample": "Mod enabled.",
    "zh": "模组已启用。"
  },
  {
    "sample": "Mod removed.",
    "zh": "模组已移除。"
  },
  {
    "sample": "Mod disabled (2 package parts).",
    "zh": "已禁用模组（共 {count} 个包部件）。"
  },
  {
    "sample": "Mod enabled (2 package parts).",
    "zh": "已启用模组（共 {count} 个包部件）。"
  },
  {
    "sample": "Mod removed (2 package parts).",
    "zh": "已移除模组（共 {count} 个包部件）。"
  },
  {
    "sample": "Mod disabled (along with 1 patcher(s)).",
    "zh": "模组已禁用（连同 {count} 个补丁器一并禁用）。"
  },
  {
    "sample": "Mod enabled (along with 1 patcher(s)).",
    "zh": "模组已启用（连同 {count} 个补丁器一并启用）。"
  },
  {
    "sample": "Mod updated (3 folder(s) from the previous version removed).",
    "zh": "模组已更新（已移除旧版本的 {count} 个残留文件夹）。"
  },
  {
    "sample": "Mod updated (still disabled).",
    "zh": "模组已更新（仍处于禁用状态）。"
  },
  {
    "sample": "Couldn't find this mod's page on the source.",
    "zh": "在模组源网站上找不到此模组的页面。"
  },
  {
    "sample": "Address is outside the active source.",
    "zh": "该链接不属于当前激活的模组源。"
  },
  {
    "sample": "The instance folder no longer exists: C:/Games/SPT. Pick the instance again under \"Change instance\".",
    "zh": "实例文件夹已不存在：{path}。请在“更换实例”中重新选择实例。"
  },
  {
    "sample": "Entry removed from the list (no tracked files).",
    "zh": "已从列表移除该条目（没有追踪的文件）。"
  },
  {
    "sample": "Mod installed. 2 SPT core file(s) shipped inside the package were skipped, to avoid breaking the installation.",
    "zh": "模组已安装。为保护 SPT 本体，跳过了压缩包中附带的 {count} 个 SPT 核心文件。"
  },
  {
    "sample": "Mod removed (along with 2 file(s) that came with it).",
    "zh": "模组已移除（连同其附带的 {count} 个文件一并移除）。"
  },
  {
    "sample": "Failed to check for updates.",
    "zh": "检查更新失败。"
  },
  {
    "sample": "Failed to search mods on Forge.",
    "zh": "在 Forge 上搜索模组失败。"
  },
  {
    "sample": "This file doesn't look like a mod list exported by this app.",
    "zh": "此文件看起来不像是本应用导出的模组列表。"
  },
  {
    "sample": "Couldn't find an SPT instance in that folder or its direct subfolders. Select the folder that has SPT.Server.exe.",
    "zh": "未能在该文件夹或其直接子文件夹中找到 SPT 实例。请选择包含 SPT.Server.exe 的文件夹。"
  },
  {
    "sample": "Enter the SPT version before checking for updates.",
    "zh": "请先填写 SPT 版本再检查更新。"
  },
  {
    "sample": "Incomplete installation: file not confirmed at destination (foo.dll).",
    "zh": "安装不完整：目标位置未确认写入文件（{detail}）。"
  },
  {
    "sample": "Mod \"SAIN\" installed and verified as a server mod.",
    "zh": "模组“{name}”已作为服务器模组安装并验证。"
  },
  {
    "sample": "Error installing: Invalid temporary path.",
    "zh": "安装出错：{detail}"
  },
  {
    "sample": "Couldn't overwrite \"a.dll\": the file is read-only or in use. Close the game and the SPT server, then try again. (EBUSY)",
    "zh": "无法覆盖“{name}”：文件为只读或正在使用中。请关闭游戏和 SPT 服务端后重试。（{code}）"
  },
  {
    "sample": "2 orphan file(s) removed.",
    "zh": "已移除 {count} 个孤立残留文件。"
  },
  {
    "sample": "Mod file/folder not found: C:/mods/x.dll",
    "zh": "找不到模组文件/文件夹：{path}"
  },
  {
    "sample": "Mod not found: MyMod",
    "zh": "找不到模组：{name}"
  },
  {
    "sample": "Couldn't download the mod from Forge (HTTP 404).",
    "zh": "无法从 Forge 下载模组（HTTP {code}）。"
  },
  {
    "sample": "Failed to download/install from Forge: empty response.",
    "zh": "从 Forge 下载/安装失败：响应内容为空。"
  },
  {
    "sample": "Failed to download/install from Forge: download incomplete (5 of 10 bytes)",
    "zh": "从 Forge 下载/安装失败：{detail}"
  },
  {
    "sample": "Instance found automatically at: C:/Games/SPT",
    "zh": "已自动找到实例：{path}"
  },
  {
    "sample": "Split instance detected: client at \"C:\\A\", server at \"C:\\B\".",
    "zh": "检测到分离式实例：客户端位于“{client}”，服务端位于“{server}”。"
  },
  {
    "sample": "File \"x.exe\" isn't .zip, .7z, or .rar.",
    "zh": "文件“{name}”不是 .zip、.7z 或 .rar 压缩包。"
  },
  {
    "sample": "Unsupported archive format: .tar. Use .zip, .7z, or .rar.",
    "zh": "不支持的压缩包格式：{ext}。请使用 .zip、.7z 或 .rar。"
  },
  {
    "sample": "Mod path not found: C:/mods/x",
    "zh": "模组路径不存在：{path}"
  },
  {
    "sample": "List exported with 5 mod(s) to list.json.",
    "zh": "已导出包含 {count} 个模组的列表到 {file}。"
  },
  {
    "sample": "Compared against 5 mod(s) from the imported list.",
    "zh": "已与导入列表中的 {count} 个模组进行比较。"
  },
  {
    "sample": "Error reading the file: EACCES",
    "zh": "读取文件出错：{detail}"
  },
  {
    "sample": "Couldn't check for updates: sp-mod.com (official) didn't respond.",
    "zh": "无法检查更新：{detail}"
  },
  {
    "sample": "Couldn't load the changelog: Forge didn't respond.",
    "zh": "无法加载更新日志：{detail}"
  },
  {
    "sample": "sp-mod.com returned 404 for the changelog.",
    "zh": "{source} 在请求更新日志时返回了 {code}。"
  },
  {
    "sample": "Addon \"Extra\" 1.2.0 installed.",
    "zh": "附加组件“{name}” {version} 已安装。"
  },
  {
    "sample": "Addon \"Extra\" removed.",
    "zh": "附加组件“{name}”已移除。"
  },
  {
    "sample": "Addon \"Extra\" doesn't say where its files go. Follow the instructions on its page.",
    "zh": "附加组件“{name}”未说明文件应放置的位置，请按它页面上的说明操作。"
  },
  {
    "sample": "Addon \"Extra\" has no files to install. Follow the instructions on its page.",
    "zh": "附加组件“{name}”没有可安装的文件，请按它页面上的说明操作。"
  },
  {
    "sample": "Couldn't install addon \"Extra\": a file is in use. Close the game and the SPT server, then try again.",
    "zh": "无法安装附加组件“{name}”：{detail}"
  },
  {
    "sample": "This addon isn't installed.",
    "zh": "此附加组件尚未安装。"
  },
  {
    "sample": "Invalid addon.",
    "zh": "附加组件信息无效。"
  },
  {
    "sample": "Close the game and the SPT server before repairing the installation.",
    "zh": "请先关闭游戏和 SPT 服务端再修复安装。"
  },
  {
    "sample": "Quarantined item not found.",
    "zh": "找不到隔离区中的该项目。"
  },
  {
    "sample": "Can't restore \"a.dll\": something already exists at C:/mods/a.dll.",
    "zh": "无法恢复“{name}”：目标位置已存在同名文件或文件夹（{target}）。"
  },
  {
    "sample": "Couldn't restore \"a.dll\": EBUSY",
    "zh": "无法恢复“{name}”：{detail}"
  },
  {
    "sample": "\"a.dll\" restored to C:/mods/a.dll.",
    "zh": "“{name}”已恢复到 {target}。"
  },
  {
    "sample": "This problem isn't there anymore. Run the check again.",
    "zh": "该问题已不存在，请重新运行检查。"
  },
  {
    "sample": "This problem has no automatic fix.",
    "zh": "该问题没有自动修复方法。"
  },
  {
    "sample": "Couldn't finish the fix: a file is in use (a.dll). Close the game and the SPT server, then try again.",
    "zh": "无法完成修复：文件正在被占用（{detail}）。请关闭游戏和 SPT 服务端后重试。"
  },
  {
    "sample": "\"X\" is in both the active and the disabled folder. Remove one of the two copies first.",
    "zh": "“{name}”同时存在于启用和禁用文件夹中。请先移除其中一份副本。"
  },
  {
    "sample": "Couldn't move \"X\": it's in use by another program. Close the game, the SPT server and any folder window showing it, then try again. (EPERM)",
    "zh": "无法移动“{name}”：正被其他程序占用。请关闭游戏、SPT 服务端以及显示它的文件夹窗口后重试。（{code}）"
  },
  {
    "sample": "Duplicate copy removed. The other copy is still installed.",
    "zh": "重复副本已移除，另一份副本仍保持安装。"
  },
  {
    "sample": "Error toggling the mod: EBUSY",
    "zh": "切换模组启用状态时出错：{detail}"
  },
  {
    "sample": "Error removing the mod: EBUSY",
    "zh": "移除模组时出错：{detail}"
  },
  {
    "sample": "Installed version set to 1.2.3.",
    "zh": "安装版本已手动设为 {version}。"
  },
  {
    "sample": "Installed version cleared.",
    "zh": "已清除手动填写的安装版本。"
  },
  {
    "sample": "An installation is still running. Try again when it finishes.",
    "zh": "仍有安装任务正在进行，请等它完成后再试。"
  },
  {
    "sample": "Mod profile \"Alpha\" created.",
    "zh": "模组配置“{name}”已创建。"
  },
  {
    "sample": "Enter a name for the profile.",
    "zh": "请为配置输入一个名称。"
  },
  {
    "sample": "Mod profile not found.",
    "zh": "找不到该模组配置。"
  },
  {
    "sample": "Mod profile renamed to \"Beta\".",
    "zh": "模组配置已重命名为“{name}”。"
  },
  {
    "sample": "Switch to another mod profile before deleting this one.",
    "zh": "请先切换到另一个模组配置再删除当前配置。"
  },
  {
    "sample": "Mod profile \"Old\" deleted.",
    "zh": "模组配置“{name}”已删除。"
  },
  {
    "sample": "Switched to mod profile \"New\".",
    "zh": "已切换到模组配置“{name}”。"
  },
  {
    "sample": "Mod profile \"Imported\" imported with 5 mod(s).",
    "zh": "模组配置“{name}”已导入（包含 {count} 个模组）。"
  },
  {
    "sample": "Close the game and the SPT server before switching mod profiles.",
    "zh": "请先关闭游戏和 SPT 服务端再切换模组配置。"
  },
  {
    "sample": "Paste the mod's page address or its numeric id.",
    "zh": "请粘贴模组页面的网址或数字 ID。"
  },
  {
    "sample": "Couldn't find that mod on Forge.",
    "zh": "未能在 {source} 上找到该模组。"
  },
  {
    "sample": "Linked to \"MyMod\".",
    "zh": "已关联到“{name}”。"
  },
  {
    "sample": "SPT.Server.exe wasn't found in this instance.",
    "zh": "在此实例中找不到 SPT.Server.exe。"
  },
  {
    "sample": "SPT.Launcher.exe wasn't found in this instance.",
    "zh": "在此实例中找不到 SPT.Launcher.exe。"
  },
  {
    "sample": "The server is already running.",
    "zh": "服务端已经在运行中。"
  },
  {
    "sample": "The launcher is already running.",
    "zh": "启动器已经打开了。"
  },
  {
    "sample": "Starting the SPT server...",
    "zh": "正在启动 SPT 服务端……"
  },
  {
    "sample": "Starting the SPT launcher...",
    "zh": "正在打开 SPT 启动器……"
  },
  {
    "sample": "Couldn't start SPT.Server.exe: Wine isn't installed. Start it from your launcher (Steam/Lutris/Bottles), or install the native Linux build of SPT.",
    "zh": "无法启动 {target}：未安装 Wine。请从你的启动器（Steam/Lutris/Bottles）中打开，或安装 SPT 的 Linux 原生版本。"
  },
  {
    "sample": "Couldn't start SPT.Server.exe: ENOENT",
    "zh": "无法启动 {target}：{detail}"
  },
  {
    "sample": "Invalid target.",
    "zh": "目标无效。"
  },
  {
    "sample": "Invalid mod.",
    "zh": "模组信息无效。"
  },
  {
    "sample": "The bundled 7-Zip helper (7za.exe) is missing. Extract the full folder first.",
    "zh": "未找到随附的 7-Zip 组件（7za.exe）。这通常是因为直接在压缩包内运行而未先完整解压，或文件被杀毒软件隔离。请把 SPT Mod Manager 整个文件夹解压出来（或使用安装程序）后重试。"
  },
  {
    "sample": "The archive is damaged or incomplete, so it can't be opened. Download it again; if it keeps failing, the file on the mod page itself may be broken.",
    "zh": "压缩包损坏或不完整，无法打开。请重新下载；如果仍然失败，模组页面上的原文件本身可能有损坏。{extra}"
  },
  {
    "sample": "The downloaded file is empty. Download it again.",
    "zh": "下载的文件为空，请重新下载。"
  },
  {
    "sample": "The server sent a web page instead of the mod file.",
    "zh": "服务器返回了网页而不是模组文件。请稍后重试，或在浏览器中通过模组页面下载。"
  },
  {
    "sample": "download incomplete (5 of 10 bytes)",
    "zh": "下载不完整（{done} / {total} 字节）"
  },
  {
    "sample": "sp-mod.com didn't respond (timeout).",
    "zh": "{source} 无响应（{reason}）。"
  },
  {
    "sample": "sp-mod.com didn't respond.",
    "zh": "{source} 无响应。"
  },
  {
    "sample": "File rejected for security reasons: suspicious entry in the .7z (\"../../evil.dll\").",
    "zh": "出于安全原因已拒绝该文件：{format} 压缩包内存在可疑路径条目（“{entry}”）。"
  }
];
const ALL_LANGS: Lang[] = ["pt-BR", "zh-CN", "ru", "fr", "ja", "de"];

console.log("\n107 regras únicas: en original, demais idiomas traduzidos e sem placeholder cru");
for (const c of CASES) {
  const en = translateBackendMessage(c.sample, "en");
  const zh = translateBackendMessage(c.sample, "zh-CN");
  const outs = ALL_LANGS.map(l => translateBackendMessage(c.sample, l));
  const cleanAll = ALL_LANGS.every((l, i) => outs[i].length > 0 && !/\{\w+\}/.test(outs[i]));
  const hasCjk = /[\u4e00-\u9fff]/.test(zh) && zh !== c.sample;
  const tmplHasCjk = /[\u4e00-\u9fff]/.test(c.zh);
  check(c.sample.slice(0, 46), [en, hasCjk, cleanAll, tmplHasCjk], [c.sample, true, true, true]);
}

{
  const bmsgKeys = Object.keys(DICTIONARIES.en).filter(k => k.startsWith("bmsg."));
  check("bmsg.* no dicionário en inclui extras", bmsgKeys.length, 111);
  const todasTraduzidas = SUPPORTED_LANGS.filter(l => l !== "en").every(l =>
    bmsgKeys.every(k => Boolean(DICTIONARIES[l][k]) && DICTIONARIES[l][k] !== DICTIONARIES.en[k])
  );
  check("todo bmsg.* existe nos 7 idiomas e difere do inglês nos demais idiomas", todasTraduzidas, true);
}

console.log("\ncasos exatos de ramificação, aninhamento e parâmetros");
check("ramo server mod zh", translateBackendMessage('Mod "SAIN" installed and verified as a server mod.', "zh-CN"), "模组“SAIN”已作为服务器模组安装并验证。");
check("ramo client mod zh", translateBackendMessage('Mod "Fika" installed and verified as a client mod.', "zh-CN"), "模组“Fika”已作为客户端模组安装并验证。");
check("aninhamento erro install zh", translateBackendMessage("Error installing: Invalid temporary path.", "zh-CN"), "安装出错：临时路径无效。");
check("aninhamento forge download + bytes zh", translateBackendMessage("Failed to download/install from Forge: download incomplete (5 of 10 bytes)", "zh-CN"), "从 Forge 下载/安装失败：下载不完整（5 / 10 字节）");
check("addon install ocupa arquivo frase inteira zh", translateBackendMessage('Couldn\'t install addon "Extra": a file is in use. Close the game and the SPT server, then try again.', "zh-CN"), "无法安装附加组件“Extra”：文件正在被占用。请关闭游戏和 SPT 服务端后重试。");
check("ramo addon remove zh", translateBackendMessage('Couldn\'t remove addon "Extra": permiso', "zh-CN"), "无法移除附加组件“Extra”：permiso");
check("ramo addon download ru", translateBackendMessage('Couldn\'t download addon "Extra": timeout', "ru"), "Не удалось скачать аддон «Extra»: timeout");
check("HTTP código param zh", translateBackendMessage("Couldn't download the mod from Forge (HTTP 404).", "zh-CN"), "无法从 Forge 下载模组（HTTP 404）。");
check("split instance 2 grupos ja", translateBackendMessage('Split instance detected: client at "C:\\A", server at "C:\\B".', "ja"), "分割インスタンスを検出：クライアント「C:\\A」、サーバー「C:\\B」。");
check("arquivo inseguro 2 grupos de", translateBackendMessage('File rejected for security reasons: suspicious entry in the .7z ("../evil.dll").', "de"), "Datei aus Sicherheitsgründen abgelehnt: verdächtiger Eintrag im .7z („../evil.dll“).");

const sufixoRaw = "The archive is damaged or incomplete, so it can't be opened. Download it again; if it keeps failing, the file on the mod page itself may be broken.";
const sufixoMsg = sufixoRaw + " (C:\\arquivo.zip)";
const sufixoZh = translateBackendMessage(sufixoMsg, "zh-CN");
check("sufixo técnico {extra} preservado no fim", sufixoZh.endsWith("(C:\\arquivo.zip)") && sufixoZh.startsWith("压缩包损坏"), true);

console.log("\ncontrato de notificação única no App.tsx (AST)");
{
  const file = path.join("src", "App.tsx");
  const sf = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  function contarPushToast(nome: string): number {
    let count = 0;
    const visita = (n: ts.Node) => {
      if (ts.isFunctionDeclaration(n) && n.name && n.name.text === nome) {
        const contar = (x: ts.Node) => {
          if (ts.isCallExpression(x) && x.expression.getText(sf) === "pushToast") count++;
          ts.forEachChild(x, contar);
        };
        if (n.body) contar(n.body);
        return;
      }
      ts.forEachChild(n, visita);
    };
    visita(sf);
    return count;
  }
  check("handleDrop sem pushToast por item (só o de arquivo inválido)", contarPushToast("handleDrop"), 1);
  check("instalarDoCatalogo reporta só no card da fila (0 pushToast)", contarPushToast("instalarDoCatalogo"), 0);
  check("handleInstallUpdate reporta só no card da fila (0 pushToast)", contarPushToast("handleInstallUpdate"), 0);
  check("instalarAtualizacao não dispara pushToast (0 pushToast)", contarPushToast("instalarAtualizacao"), 0);
  check("handleUpdateAll mantém apenas o toast de resumo (1)", contarPushToast("handleUpdateAll"), 1);
  check("handleInstall (botão) mantém seu toast único (1)", contarPushToast("handleInstall"), 1);
}

console.log("\n" + ok + " ok, " + fail + " falhas\n");
process.exit(fail ? 1 : 0);
