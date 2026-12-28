import type { StoryCaseId } from './story-state';

interface Discovery {
  caseId: StoryCaseId;
  documentId: string;
  landmark: string;
  hint?: string;
  acknowledgement: string;
}

export const DISCOVERIES: Readonly<Record<string, Discovery>> = {
  '001-d1': { caseId: 'tutorial', documentId: 'doc-001-d1', landmark: 'Cottage window', hint: 'Look closely at the cottage on departure.', acknowledgement: 'Window drawing filed' },
  '001-d2': { caseId: 'tutorial', documentId: 'doc-001-d2', landmark: 'Meadow fence', hint: 'Watch the fence beyond the pond.', acknowledgement: 'Loose paperwork filed' },
  '002-d1': { caseId: 'mt-blunder', documentId: 'doc-002-d1', landmark: 'Ranger log desk', hint: 'Watch for an open lockbox before the rope bridge.', acknowledgement: 'Ranger log filed' },
  '002-d2': { caseId: 'mt-blunder', documentId: 'doc-002-d2', landmark: 'Disputed rock shrine', hint: 'Look for a gold seal beyond the flume.', acknowledgement: 'Shrine tag filed' },
  '003-d1': { caseId: 'mt-wipeout', documentId: 'doc-003-d1', landmark: 'Weather schematic board', hint: 'Check the plans near the weather tower.', acknowledgement: 'Weather schematic filed' },
  '003-d2': { caseId: 'mt-wipeout', documentId: 'doc-003-d2', landmark: 'Frosted guardian badge', hint: 'Look in the frost beside the broken sled.', acknowledgement: 'Guardian pass filed' },
  '004-d1': { caseId: 'mt-sizzle', documentId: 'doc-004-d1', landmark: 'Guest reviews wall', hint: 'Read the basalt review wall past the first lava bay.', acknowledgement: 'Guest review filed' },
  '004-d2': { caseId: 'mt-sizzle', documentId: 'doc-004-d2', landmark: 'Emergency geothermal valve', hint: 'Spot the rusted pressure valve along the upper chimney.', acknowledgement: 'Inspection tag filed' },
  '005-d1': { caseId: 'mt-mirage', documentId: 'doc-005-d1', landmark: 'Wind guardian mural', hint: 'Watch the illuminated temple mural past the first slab.', acknowledgement: 'Mural rubbing filed' },
  '005-d2': { caseId: 'mt-mirage', documentId: 'doc-005-d2', landmark: 'Rejected builders’ tablet', hint: 'Check the cracked stone tablet near the temple exit.', acknowledgement: 'Transit tablet filed' },
  '006-d1': { caseId: 'mt-audacity', documentId: 'doc-006-d1', landmark: 'Staff directory board', hint: 'Read the brass directory just past the gates.', acknowledgement: 'Directory filed' },
  '006-d2': { caseId: 'mt-audacity', documentId: 'doc-006-d2', landmark: 'Builders’ queue ticket', hint: 'Check the oldest ticket in the intake queue.', acknowledgement: 'Queue ticket filed' },
};
