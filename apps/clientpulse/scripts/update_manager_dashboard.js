const fs = require('fs');
const path = require('path');

const targetPath = path.resolve('..', 'ClientPulse CustomApp', 'components', 'dashboard', 'ManagerDashboard.jsx');
let content = fs.readFileSync(targetPath, 'utf8');

// 1. Add imports if not present
if (!content.includes('ExpansionDetailModal')) {
  content = content.replace(
    "import { NRRModal } from './NRRModal';",
    `import { NRRModal } from './NRRModal';
import { ExpansionDetailModal } from './ExpansionDetailModal';
import { AddonProjectsWidget } from './AddonProjectsWidget';
import { ExpansionLeaderboardWidget } from './ExpansionLeaderboardWidget';
import { QbrMeetingsWidget } from './QbrMeetingsWidget';
import { ChurnedAccountsWidget } from './ChurnedAccountsWidget';
import { CsmSkillsDrillDownWidget } from './CsmSkillsDrillDownWidget';
import { ManagerProductUpdatesWidget } from './ManagerProductUpdatesWidget';
import { ManagerAiResearcherWidget } from './ManagerAiResearcherWidget';
import { LeadershipCheckinReadOnlyModal } from '../client/ConfirmCheckinModal';`
  );
}

// 2. Add state variables
if (!content.includes('showExpansionModal')) {
  content = content.replace(
    "const [showNRRModal, setShowNRRModal] = useState(false);",
    `const [showNRRModal, setShowNRRModal] = useState(false);
  const [showExpansionModal, setShowExpansionModal] = useState(false);
  const [selectedCheckinClient, setSelectedCheckinClient] = useState(null);
  const [showLeadershipCheckinModal, setShowLeadershipCheckinModal] = useState(false);`
  );
}

// 3. Update DEFAULT_WIDGET_ORDER to include all required manager widgets
const oldDefault = `'health-overview', 'region-breakdown', 'renewals-overview',
    'health-trend', 'at-risk-clients', 'growth-opportunities',
    'team-performance', 'platform-usage', 'key-insights',`;

const newDefault = `'health-overview', 'region-breakdown', 'renewals-overview',
    'health-trend', 'addon-projects', 'expansion-leaderboard',
    'qbr-meetings', 'churned-accounts', 'csm-skills',
    'at-risk-clients', 'growth-opportunities', 'team-performance',
    'platform-usage', 'product-updates', 'ai-researcher', 'key-insights',`;

content = content.replace(oldDefault, newDefault);

fs.writeFileSync(targetPath, content, 'utf8');
console.log('Successfully updated ManagerDashboard.jsx stage 1');
