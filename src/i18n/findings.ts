import type { Finding } from '../core/types';
import type { Locale } from './index';

export interface FindingCopy {
  title: string;
  explanation: string;
  recommendation: string;
}

export const chineseRuleCopy: Readonly<Record<string, FindingCopy>> = {
  'credentials.env-file-added': {
    title: '环境变量文件被加入版本库',
    explanation: '新增的 .env 文件常用于保存部署凭证；文件也可能只含非敏感设置，因此需要人工确认。',
    recommendation:
      '检查完整文件，将真实密钥迁移到受控的密钥存储，并在不应提交时将该文件加入忽略列表。',
  },
  'credentials.private-key': {
    title: '可能新增了私钥材料',
    explanation: '新增行出现私钥头部；格式匹配不能证明密钥有效，需要人工确认是否包含可用私钥。',
    recommendation: '从变更中移除私钥；若密钥曾可用，请在合并前吊销或轮换。',
  },
  'credentials.aws-access-key': {
    title: '新增内容符合 AWS Access Key 格式',
    explanation: '该值的外形符合 AWS Access Key ID；规则不会验证其有效性，需要人工确认。',
    recommendation: '从源码中移除该值；若为真实凭证，请立即轮换关联凭证。',
  },
  'credentials.github-token': {
    title: '新增内容符合 GitHub Token 格式',
    explanation: '该值符合常见 GitHub Token 格式；规则不会验证 Token 是否真实可用。',
    recommendation: '删除明文值；若为真实 Token，请通过 GitHub 吊销或轮换。',
  },
  'credentials.database-url': {
    title: '数据库连接串可能包含账号密码',
    explanation: '新增数据库 URL 似乎同时内嵌用户名和密码；是否为真实凭证仍需人工确认。',
    recommendation: '改用受控的运行时密钥来源；若密码已暴露，请将其轮换。',
  },
  'credentials.bearer-token': {
    title: '可能新增了明文 Bearer Token',
    explanation: '新增 Authorization 内容包含形似明文 Bearer Token 的值；规则无法判断其是否可用。',
    recommendation: '改为引用受控密钥；若 Token 真实有效，请吊销或轮换。',
  },
  'credentials.hardcoded-secret': {
    title: '代码中可能硬编码了凭证',
    explanation: '敏感名称被赋予了非占位、形似凭证的字面量；这是启发式提醒，不代表已确认泄露。',
    recommendation: '改用运行时密钥来源；若字面量是真实凭证，请在合并前移除并轮换。',
  },
  'commands.download-pipe-shell': {
    title: '下载内容被直接管道执行',
    explanation:
      '新增命令在缺少独立审查步骤时直接执行下载内容，需要确认来源、完整性校验和执行边界。',
    recommendation: '先下载到文件，校验固定哈希或签名并检查内容，再显式调用解释器。',
  },
  'commands.eval': {
    title: '新增了动态 eval 执行',
    explanation: '动态求值会把数据转换为可执行代码；规则无法判断输入是否受信任，因此需要人工复核。',
    recommendation: '使用解析器或明确的操作白名单替代动态求值。',
  },
  'commands.rm-rf': {
    title: '新增了递归强制删除命令',
    explanation:
      '当目标变量展开异常时，递归强制删除可能影响超出预期的数据，需要确认目标和保护措施。',
    recommendation: '校验解析后的绝对路径并限制在目标目录，尽量采用范围更窄且非强制的删除方式。',
  },
  'commands.chmod-777': {
    title: '新增了全员可写权限',
    explanation: '权限 777 允许所有本地用户写入；是否确有必要需要人工确认。',
    recommendation: '仅授予进程所需的属主或属组权限，并记录所有权模型。',
  },
  'commands.powershell-download-execute': {
    title: 'PowerShell 可能下载后直接执行',
    explanation: '新增命令似乎直接执行网络下载内容，需要确认端点、版本固定和完整性校验。',
    recommendation: '先保存内容并验证可信签名或哈希，只执行已验证的文件。',
  },
  'commands.tls-verification-disabled': {
    title: '可能关闭了 TLS 或证书校验',
    explanation: '新增设置可能绕过证书验证，使非可信端点能够冒充目标服务；具体影响需结合环境确认。',
    recommendation: '恢复证书校验，并安装或引用正确的可信 CA，而不是绕过检查。',
  },
  'commands.sensitive-value-logged': {
    title: '敏感环境变量可能被写入日志',
    explanation:
      '新增日志命令引用了名称形似敏感信息的变量；变量名只是启发式线索，需要确认实际输出。',
    recommendation: '移除该输出，或仅记录经过明确脱敏的非敏感状态。',
  },
  'ci.write-all-permissions': {
    title: '工作流请求 write-all 权限',
    explanation: '新增设置向工作流令牌授予广泛写权限；这是人工复核提醒，不代表工作流一定可被利用。',
    recommendation: '用每个任务实际需要的最小、显式读写权限替代 write-all。',
  },
  'ci.pull-request-target': {
    title: '新增 pull_request_target 触发器',
    explanation: 'pull_request_target 在基础仓库安全上下文中运行；代码检出和密钥使用需要重点复核。',
    recommendation: '确认不可信 PR 代码不会在基础仓库凭证或写权限下执行。',
  },
  'ci.permission-expanded': {
    title: '工作流新增写权限',
    explanation: '工作流新增了显式写权限；该权限可能必要，但作用域和任务信任边界需要确认。',
    recommendation: '尽量将权限限制到单个任务，并验证该任务使用的输入均可信。',
  },
  'ci.third-party-action-unpinned': {
    title: '第三方 Action 未固定到提交',
    explanation: '第三方 Action 使用可变标签或分支，而非完整提交 SHA；需确认发布者和更新策略。',
    recommendation: '固定到已审查的完整提交 SHA，并在注释中记录对应发行版本。',
  },
  'ci.secret-logged': {
    title: '工作流密钥可能被输出',
    explanation:
      '新增输出命令引用 GitHub Actions secret；密钥经过转换时可能绕过自动遮罩，需要人工确认。',
    recommendation: '删除密钥输出，只记录不含敏感信息的成功或失败状态。',
  },
  'ci.suspicious-shell-command': {
    title: '工作流新增高风险 Shell 命令',
    explanation: '命令具有破坏性或直接执行特征；这是启发式提醒，不代表已经确认漏洞。',
    recommendation: '改用已验证的制品和范围受限的命令，并确保不可信事件数据不能控制参数。',
  },
  'infrastructure.file-changed': {
    title: '基础设施配置发生变化',
    explanation:
      'Terraform、Kubernetes、Docker、Helm 或 Nginx 配置发生变化；这是变更范围提醒，不是安全结论。',
    recommendation: '请基础设施负责人复核变更计划、运行权限、网络暴露和回滚流程。',
  },
  'infrastructure.production-config-changed': {
    title: '生产环境配置发生变化',
    explanation: '路径名称表明该配置可能面向生产环境；路径判断属于启发式，需要确认真实部署范围。',
    recommendation: '合并前复核生产差异、部署顺序、监控和回滚方案。',
  },
  'infrastructure.privileged-container': {
    title: '新增容器 privileged 模式',
    explanation: 'privileged 模式会显著削弱容器隔离，需要确认工作负载和环境是否确实需要。',
    recommendation: '移除 privileged，仅授予所需的 Linux capability、设备或挂载。',
  },
  'infrastructure.docker-socket-mounted': {
    title: '新增 Docker 守护进程套接字挂载',
    explanation: '访问 Docker socket 通常意味着可控制宿主守护进程，需要确认信任边界和必要性。',
    recommendation: '避免挂载 socket，或改用权限受限的代理、无根构建服务或隔离守护进程。',
  },
  'infrastructure.container-root-user': {
    title: '容器被显式配置为 root 用户',
    explanation: '新增配置选择 UID 0 或 root；部分镜像可能需要，但宿主机和卷影响必须复核。',
    recommendation: '使用专用非 root UID，并将文件权限和 capability 限制到最小。',
  },
  'infrastructure.wildcard-listener': {
    title: '服务可能监听全部网络接口',
    explanation: '新增了通配绑定地址；是否能从外部访问取决于网络控制，需要人工确认。',
    recommendation: '仅绑定所需接口，或明确验证防火墙、入口和身份验证控制。',
  },
  'database.schema-or-migration-changed': {
    title: '数据库 Schema 或迁移文件发生变化',
    explanation: '数据库相关文件发生变化；路径或扩展名判断用于提醒复核数据兼容性和部署顺序。',
    recommendation: '复核正向迁移、滚动部署兼容性、备份需求和回滚行为。',
  },
  'database.drop-statement': {
    title: '新增 DROP 语句',
    explanation: '新增语句可能删除数据库对象，需要确认目标、执行环境和数据保留影响。',
    recommendation: '优先采用分阶段兼容迁移，保留必要数据，并记录经过测试的恢复或回滚方案。',
  },
  'database.truncate-statement': {
    title: '新增 TRUNCATE 语句',
    explanation: 'TRUNCATE 可能删除全部行且恢复选择有限，需要确认操作意图和范围。',
    recommendation: '要求明确的操作计划、备份验证、环境保护和经过测试的恢复流程。',
  },
  'database.delete-without-where': {
    title: 'DELETE 语句未发现明显 WHERE 条件',
    explanation:
      '变更行以 DELETE 开始，但同一行未发现 WHERE；条件可能位于多行语句中，因此需人工确认。',
    recommendation: '检查完整语句，加入明确且经过测试的条件，或记录全表删除的有意设计。',
  },
  'database.destructive-migration': {
    title: '迁移中可能包含破坏性操作',
    explanation: '迁移新增的操作可能丢弃数据或 Schema；规则无法判断是否已有安全的分阶段发布方案。',
    recommendation: '确认备份和恢复，尽量采用先扩展后收缩的迁移方式，并在类生产数据上测试。',
  },
  'database.rollback-not-evident': {
    title: '本次 diff 中未发现明显迁移回滚',
    explanation:
      '迁移发生变化，但未发现明显 down、rollback 文件或方法；部分系统可能采用有意的仅向前恢复。',
    recommendation: '部署前记录并测试回滚路径，或明确前向修复和数据恢复流程。',
  },
  'auth.sensitive-area-changed': {
    title: '认证或访问控制区域发生变化',
    explanation:
      '变更路径或关键词涉及认证、登录、会话、权限、角色、中间件、CORS、CSRF、Cookie 或 JWT；这只是启发式复核提醒，不是漏洞结论。',
    recommendation:
      '复核信任边界、默认拒绝策略、权限变化、会话生命周期、浏览器安全控制和对应反向测试。',
  },
  'dependencies.file-changed': {
    title: '依赖清单或锁文件发生变化',
    explanation: '依赖输入或解析后的锁文件发生变化，需要确认最终软件包图是否符合预期。',
    recommendation: '复核包来源、版本约束、传递依赖、许可证影响和生成的锁文件差异。',
  },
  'dependencies.added': {
    title: '可能新增了依赖',
    explanation: '变更行看起来像新增依赖；包名、来源和版本是否符合预期需要人工确认。',
    recommendation: '接受前复核维护状况、来源、锁定版本、许可证和引入必要性。',
  },
  'dependencies.removed': {
    title: '可能移除了依赖',
    explanation: '变更行看起来像移除依赖，需要确认构建或运行路径不再使用它。',
    recommendation: '运行相关构建和测试，并清理无用导入、配置及传递依赖假设。',
  },
  'dependencies.build-config-changed': {
    title: '构建配置发生变化',
    explanation: '构建工具配置文件发生变化，需要确认制品、环境假设和可复现性。',
    recommendation: '在受支持环境中执行干净构建，并检查输出和包体差异。',
  },
  'dependencies.release-config-changed': {
    title: '发布或制品上传配置发生变化',
    explanation: '发布路径发生变化，需要确认目标、凭证、制品和触发条件。',
    recommendation: '复核仓库地址和权限范围，保护发布触发器，并在正式发布前验证 dry run。',
  },
  'dependencies.version-changed': {
    title: '软件包版本号发生变化',
    explanation: '软件包版本号发生变化，需要确认发布意图和语义化版本影响与代码变更一致。',
    recommendation: '合并前检查发行说明、兼容性预期和发布工作流。',
  },
  'dependencies.lockfile-only-large-change': {
    title: '锁文件单独发生大幅变化',
    explanation: '本次仅修改锁文件且差异较大；可能是合法重生成，但未看到触发它的依赖清单变化。',
    recommendation: '使用项目规定的包管理器版本重生成，并确认依赖图为何在无清单变化时改变。',
  },
  'tests.file-deleted': {
    title: '测试文件被删除',
    explanation: '测试文件被移除，需要确认等价覆盖仍存在，或对应行为已被有意移除。',
    recommendation: '识别原测试覆盖的行为；除非行为确已移除，否则保留或替换测试。',
  },
  'tests.skip-added': {
    title: '新增了跳过测试标记',
    explanation: '变更行似乎禁用了测试，需要确认该跳过是否临时，以及哪些行为不再被执行。',
    recommendation: '修复根因，或记录范围明确的原因、跟踪任务和重新启用期限。',
  },
  'tests.only-added': {
    title: '新增了仅运行单个测试的标记',
    explanation: 'only 标记可能使部分测试运行器跳过其余测试，需要确认 CI 的实际执行结果。',
    recommendation: '移除 only 标记，并在合并前运行完整测试套件。',
  },
  'tests.large-source-change-without-tests': {
    title: '大量源码变化但没有测试文件变化',
    explanation:
      'diff 包含大量源码变化，但没有测试路径发生变化；测试也可能位于其他位置，因此需人工确认覆盖。',
    recommendation: '为变化行为新增或更新测试，或记录现有覆盖如何验证这些变化。',
  },
  'tests.sensitive-change-without-tests': {
    title: '敏感模块变化但没有测试文件变化',
    explanation:
      '认证、数据库、支付或权限启发式匹配了源码变化，但没有测试文件变化；这不证明测试覆盖缺失。',
    recommendation: '确认自动化测试覆盖正常、反向、授权边界、失败和回滚场景。',
  },
  'maintainability.todo-added': {
    title: '新增 TODO、FIXME 或 HACK 标记',
    explanation: '变更中加入未完成工作标记；可能是有意安排，但应明确上下文、责任人和后续动作。',
    recommendation: '合并前处理，或关联包含上下文和责任人的跟踪任务。',
  },
  'maintainability.debug-output-added': {
    title: '可能新增了调试输出',
    explanation:
      '新增行类似临时调试输出，需要确认它是否适合生产环境，且不会产生噪声或泄露敏感信息。',
    recommendation: '删除该输出，或改用正确级别并明确脱敏的项目日志组件。',
  },
  'maintainability.very-large-file-diff': {
    title: '单个文件的变更量非常大',
    explanation: '单文件差异过大会降低可靠审查能力，并可能混合生成、机械和行为变化。',
    recommendation: '拆分独立变化，隔离生成内容，并提供聚焦测试或审查说明。',
  },
  'maintainability.high-file-churn': {
    title: '单个文件的变更行数较高',
    explanation: '该文件变更量较高，需要确认差异仍然聚焦且便于审查。',
    recommendation: '尽量分离机械修改和行为变化，并为关键部分补充审查说明。',
  },
  'maintainability.unusually-large-deletion': {
    title: '删除量异常大',
    explanation: '单个文件删除了大量内容，需要确认必要行为、防护和文档没有一并丢失。',
    recommendation: '检查调用方和测试覆盖，并记录替代方案或有意移除的原因。',
  },
  'maintainability.binary-file-changed': {
    title: '二进制文件发生变化',
    explanation: '文本规则无法检查二进制内容，需要使用适当的二进制审查流程确认来源和内容。',
    recommendation: '验证来源、哈希、许可证、可复现构建路径以及提交该文件的必要性。',
  },
  'maintainability.generated-or-archive-file': {
    title: '生成或压缩制品发生变化',
    explanation:
      '路径或扩展名表明内容可能是生成、供应商、编译或压缩制品，需要确认是否应进入版本库。',
    recommendation: '优先从已审查源码可复现生成；否则记录来源并独立验证制品。',
  },
};

const syntheticCredentialCopy: Readonly<Record<string, FindingCopy>> = {
  'credentials.aws-access-key': {
    title: '明显的测试用 AWS Key 格式占位值',
    explanation:
      '凭证主体由单一字符重复组成，属于明显不可用的测试占位模式；因此本条已降级为低风险提醒，不代表真实凭证泄露。',
    recommendation: '确认该值仅用于 synthetic 测试；若测试不要求精确格式，请改用更直观的占位文本。',
  },
  'credentials.github-token': {
    title: '明显的测试用 GitHub Token 格式占位值',
    explanation:
      'Token 主体由单一字符重复组成，属于明显不可用的测试占位模式；因此本条已降级为低风险提醒，不代表真实 Token 泄露。',
    recommendation:
      '确认该值仅用于 synthetic 测试；若测试不要求精确格式，请改用 your_token_here 等明显占位值。',
  },
  'credentials.bearer-token': {
    title: '明显的测试用 Bearer Token 格式占位值',
    explanation:
      'Token 主体由单一字符重复组成，属于明显不可用的测试占位模式；因此本条已降级为低风险提醒，不代表真实 Token 泄露。',
    recommendation: '确认该值仅用于 synthetic 测试；若测试不要求精确格式，请改用更直观的占位文本。',
  },
};

export function localizeFinding(finding: Finding, locale: Locale): FindingCopy {
  if (locale === 'en') {
    return {
      title: finding.title,
      explanation: finding.explanation,
      recommendation: finding.recommendation,
    };
  }

  const syntheticCopy =
    finding.severity === 'Low' ? syntheticCredentialCopy[finding.ruleId] : undefined;

  return (
    syntheticCopy ??
    chineseRuleCopy[finding.ruleId] ?? {
      title: `需要人工复核：${finding.title}`,
      explanation: '这是一条基于路径或变更内容的确定性启发式提醒，不代表已经确认存在漏洞。',
      recommendation: '请结合变更上下文确认其必要性、影响范围与防护措施。',
    }
  );
}
