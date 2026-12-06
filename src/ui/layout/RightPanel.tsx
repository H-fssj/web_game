/** 右栏：当前选中对象的详情，四个标签页共用一个容器 */
import { useGameStore, type RightTab } from '../../store/gameStore'
import type { Character, City, GameState } from '../../core/types'
import {
  breakthroughPreview,
  charLifespan,
  charPower,
  cityDefensePower,
  cityEconomy,
  cultivationPreview,
  diplomacyRows,
  factionColor,
  factionName,
  factionOverviewRows,
  factionStance,
  inventoryTotal,
  nearestOwnCity,
  relationLabel,
  stanceName,
} from '../../core/selectors'
import { allianceOf } from '../../core/diplomacy'
import {
  ALLIANCE_MAX_MEMBERS,
  CAMPAIGN_REPUTATION,
  CAMPAIGN_STONE,
  ELECTION_INTERVAL,
  canProposeAlliance,
  electionPreview,
} from '../../core/sim/diplomacy'
import { travelTurns } from '../../core/sim/movement'
import { realmLabel } from '../../core/data/realms'
import { COMPREHENSIONS, ROOTS, TRAITS } from '../../core/data/attributes'
import { BUILDINGS } from '../../core/data/buildings'
import { SECT_CLIQUES } from '../../core/data/sects'
import { TECHNIQUES, techniqueBonuses, techniqueSlots } from '../../core/data/techniques'
import { CITY_LEVELS } from '../../core/data/cityLevels'
import { SCOUT_COST } from '../../core/data/victories'
import { cityIntelLevel, hasCityDetailIntel, hasCityGarrisonIntel, hasCityLiveIntel, intelAge } from '../../core/fog'
import { charactersInCity } from '../../core/state'
import { fmtInt, fmtPct, fmtSigned } from '../../core/format'
import { Bar, Empty, KV, Section, StatCell, Tag } from '../components/Basics'
import { OwnCityList } from '../components/CityList'
import { EventList } from '../components/EventList'
import { FactionList } from '../components/FactionList'
import { FilterList } from '../components/FilterList'
import { compareZh, type ListSort } from '../components/listFilter'
import { CharacterRoster, rosterRowsOf } from '../components/Roster'
import { Btn, TabBar } from '../components/Controls'

const TABS: Array<{ key: RightTab; label: string }> = [
  { key: 'city', label: '城池' },
  { key: 'char', label: '修士' },
  { key: 'faction', label: '势力' },
  { key: 'diplomacy', label: '外交' },
  { key: 'event', label: '事件' },
]

function roleName(role: 'mayor' | 'general' | 'sheriff'): string {
  if (role === 'mayor') return '城主'
  if (role === 'general') return '主将'
  return '治安官'
}

function OwnCityTab({ game, city }: { game: GameState; city: City }) {
  const openModal = useGameStore((state) => state.openModal)
  const selectCharacter = useGameStore((state) => state.selectCharacter)
  const isOwn = city.owner === game.playerId
  const level = CITY_LEVELS[city.level]
  const economy = cityEconomy(game, city)
  const defense = cityDefensePower(game, city)
  const garrison = charactersInCity(game, city.id)
  const built = Object.entries(city.buildings).filter(([, value]) => !!value && value > 0)
  const officials = (['mayor', 'general', 'sheriff'] as const).map((role) => ({
    role,
    character: city.officials[role] ? game.characters[city.officials[role] as string] ?? null : null,
  }))

  return (
    <>
      <div className="cityhead">
        <span className="big">{city.name}</span>
        <span className="lv">{level.name}</span>
        <span className="own" style={{ color: factionColor(game, city.owner) }}>
          {factionName(game, city.owner)}
        </span>
      </div>
      <div className="citygrid">
        <StatCell k="人口" v={fmtInt(city.population)} d={fmtPct(city.population / economy.popCap) + ' 上限'} />
        <StatCell k="粮食" v={fmtSigned(economy.foodNet)} d={economy.foodNet >= 0 ? '盈余' : '缺口'} />
        <StatCell k="灵石" v={fmtSigned(economy.netStone)} d={'税率 ' + Math.round(city.taxRate * 100) + '%'} />
        <StatCell k="城防" v={fmtInt(defense)} d={'系数 ' + economy.defense.toFixed(1)} />
      </div>

      <Section title="城池忠诚" note={Math.round(city.loyalty) + ' / 100'}>
        <Bar value={city.loyalty / 100} tone={city.loyalty < 40 ? 'red' : ''} />
        <KV k="治安官" v={officials[2].character ? officials[2].character.name + ' · ' + realmLabel(officials[2].character.realm, officials[2].character.stage) : '空缺'} />
        <KV k="驻军" v={garrison.length + ' 名修士 · ' + fmtInt(city.garrison.militia) + ' 凡兵'} />
        <KV k="建筑槽位" v={built.length + ' / ' + level.slots} />
      </Section>

      <Section title="职位">
        {officials.map((entry) => (
          <div className="official" key={entry.role}>
            <span className="pos">{roleName(entry.role)}</span>
            <span className="nm">{entry.character ? entry.character.name : '空缺'}</span>
            <span className="eff">
              {entry.character ? realmLabel(entry.character.realm, entry.character.stage) : '未任命'}
            </span>
          </div>
        ))}
      </Section>

      <Section title="驻军" note={garrison.length + ' 人 · 战力 ' + fmtInt(defense)}>
        <CharacterRoster
          key={city.id}
          rows={rosterRowsOf(game, garrison)}
          onPick={selectCharacter}
          empty="城中无修士驻守"
        />
        <div className="tags" style={{ marginTop: 10 }}>
          {built.map(([key, value]) => (
            <Tag key={key} tone={BUILDINGS[key]?.category === 'military' || BUILDINGS[key]?.category === 'mystic' ? 'gold' : undefined}>
              {(BUILDINGS[key]?.name ?? key) + ' Lv' + value}
            </Tag>
          ))}
          {built.length === 0 ? <Tag tone="dim">暂无建筑</Tag> : null}
        </div>
      </Section>

      <Section title="产出来源">
        <KV k="税收" v={fmtSigned(economy.tax)} />
        <KV k="修士副产" v={fmtSigned(economy.charOutput)} />
        <KV k="矿脉 / 资源点" v={fmtSigned(economy.siteStone)} />
        <KV k="维护支出" v={fmtSigned(-economy.upkeep)} tone="down" />
      </Section>

      <div className="btnrow">
        <Btn tone="gold" onClick={() => openModal({ kind: 'city', cityId: city.id })}>
          进入城池
        </Btn>
        <Btn tone="dim" disabled={!isOwn} onClick={() => openModal({ kind: 'attack', fromCityId: city.id })}>
          出征
        </Btn>
        <Btn tone="dim" disabled={!isOwn} onClick={() => openModal({ kind: 'reinforce', fromCityId: city.id })}>
          调兵
        </Btn>
        <Btn tone="dim" disabled={!isOwn} onClick={() => openModal({ kind: 'covert', cityId: city.id })}>
          密战
        </Btn>
      </div>
    </>
  )
}

/**
 * 非己方城池：只给「看得到」的公开情报（规模、城防、守军、可见建筑），
 * 内政细节留白，主动作是发起出征。
 */
function EnemyCityTab({ game, city }: { game: GameState; city: City }) {
  const openModal = useGameStore((state) => state.openModal)
  const dispatch = useGameStore((state) => state.dispatch)
  const intel = cityIntelLevel(game, city)
  const detailed = hasCityLiveIntel(intel)
  const intelKnown = hasCityDetailIntel(intel)
  const garrisonIntel = hasCityGarrisonIntel(intel)
  const age = intelAge(game, city)
  const level = CITY_LEVELS[city.level]
  const economy = cityEconomy(game, city)
  const defense = cityDefensePower(game, city)
  const garrison = garrisonIntel ? charactersInCity(game, city.id) : []
  const garrisonPower = garrison.reduce((sum, character) => sum + charPower(game, character), 0)
  const built = detailed ? Object.entries(city.buildings).filter(([, value]) => !!value && value > 0) : []
  const nearby = nearestOwnCity(game, city)
  const eta = nearby ? travelTurns(game, nearby.city.id, city.id) : 0
  const stance = city.owner ? factionStance(game, city.owner) : null
  const canMarch = !!nearby && intelKnown && stance !== 'alliance'
  const marchHint = !nearby
    ? '本宗已无城池可以发兵'
    : !intelKnown
      ? '情报不足：先派细作遣探，再决定是否出征'
      : stance === 'alliance'
        ? '盟友城池不可攻打'
        : stance !== 'war' && stance !== null
          ? '尚未宣战，请先在外交页宣战'
          : '从「' + (nearby?.city.name ?? '') + '」发兵攻打' + city.name
  const displayName = intel === 'unknown' ? '未探明的城池' : city.name
  const scout = () => {
    if (!nearby) return
    dispatch({ kind: 'scout', fromCityId: nearby.city.id, targetCityId: city.id })
  }

  return (
    <>
      <div className="cityhead">
        <span className="big">{displayName}</span>
        {intel === 'unknown' ? <span className="lv">未知</span> : <span className="lv">{level.name}</span>}
        {intel !== 'unknown' ? (
          <span className="own" style={{ color: factionColor(game, city.owner) }}>
            {factionName(game, city.owner)}
          </span>
        ) : null}
      </div>

      {intel !== 'visible' ? (
        <div className={'intel-banner' + (detailed ? '' : ' dim')}>
          {intel === 'stale'
            ? '旧报：' + (age ?? 0) + ' 回合前探明。守军数字可能已变，城防与建筑不可靠。'
            : intel === 'explored'
              ? '只知此处有一座城，城防、守军与内政均未探明。'
              : '此地仍被战争迷雾覆盖。'}
        </div>
      ) : (
        <div className="intel-banner live">实时情报：视野内，城防与守军可信。</div>
      )}

      {intel === 'unknown' || intel === 'explored' ? (
        <>
          <div className="citygrid">
            <StatCell k="位置" v={city.hex.c + ',' + city.hex.r} d="已探明坐标" />
            <StatCell k="规模" v="未知" d="需遣探" />
            <StatCell k="守军" v="未知" d="需遣探" />
            <StatCell k="城防" v="未知" d="需遣探" />
          </div>
          <Section title="进军路线" note={nearby ? '先遣探' : '无可出征城池'}>
            {nearby ? (
              <>
                <KV k="出发城池" v={nearby.city.name} />
                <KV k="距离" v={nearby.distance + ' 格'} />
                <KV k="预计抵达" v={eta >= 999 ? '无路可达' : eta + ' 回合'} tone="gold" />
              </>
            ) : (
              <Empty>本宗已无城池可以发兵</Empty>
            )}
          </Section>
          <div className="btnrow">
            <Btn tone="gold" disabled={!nearby} title={'耗 ' + SCOUT_COST + ' 灵石，探明城池并刷新情报'} onClick={scout}>
              遣探（{SCOUT_COST} 灵石）
            </Btn>
            <Btn tone="dim" disabled={!canMarch} title={marchHint} onClick={() => nearby && openModal({ kind: 'attack', fromCityId: nearby.city.id, toCityId: city.id })}>
              出征
            </Btn>
          </div>
        </>
      ) : (
        <>
          <div className="citygrid">
            <StatCell k="人口" v={fmtInt(city.population)} d={fmtPct(city.population / economy.popCap) + ' 上限'} />
            <StatCell k="城防" v={fmtInt(defense)} d={'系数 ' + economy.defense.toFixed(1)} />
            <StatCell k="守军修士" v={garrison.length + ' 名'} d={'战力 ' + fmtInt(garrisonPower)} />
            <StatCell k="凡兵" v={fmtInt(city.garrison.militia)} d={detailed ? '守备' : '旧报'} />
          </div>

          <Section title="进军路线" note={nearby ? '可出征' : '无可出征城池'}>
            {nearby ? (
              <>
                <KV k="出发城池" v={nearby.city.name} />
                <KV k="距离" v={nearby.distance + ' 格'} />
                <KV k="预计抵达" v={eta >= 999 ? '无路可达' : eta + ' 回合'} tone="gold" />
                <div className="tags" style={{ marginTop: 8 }}>
                  <Tag>{city.specialty}</Tag>
                  <Tag tone="gold">{level.slots} 槽位</Tag>
                  {city.isCapital ? <Tag tone="gold">宗门山门</Tag> : null}
                  {city.owner ? (
                    <Tag tone={factionStance(game, city.owner) === 'war' ? 'red' : factionStance(game, city.owner) === 'alliance' ? 'gold' : undefined}>
                      {stanceName(factionStance(game, city.owner))}
                    </Tag>
                  ) : (
                    <Tag>无主城池</Tag>
                  )}
                </div>
              </>
            ) : (
              <Empty>本宗已无城池可以发兵</Empty>
            )}
          </Section>

          {detailed ? (
            <Section title="可见建筑" note={built.length + ' / ' + level.slots}>
              <div className="tags" style={{ marginTop: 0 }}>
                {built.map(([key, value]) => (
                  <Tag
                    key={key}
                    tone={BUILDINGS[key]?.category === 'military' || BUILDINGS[key]?.category === 'mystic' ? 'gold' : undefined}
                  >
                    {(BUILDINGS[key]?.name ?? key) + ' Lv' + value}
                  </Tag>
                ))}
                {built.length === 0 ? <Tag tone="dim">未见建筑</Tag> : null}
              </div>
            </Section>
          ) : null}

          <Section title={city.owner ? '内政' : '城池状况'} note={detailed ? (city.owner ? '细作未探明' : '无主') : '旧报'}>
            <div style={{ fontSize: 11, lineHeight: 1.8, color: 'var(--muted)' }}>
              {detailed
                ? city.owner
                  ? '忠诚、税率、产出与官职需破城后才能查看。攻打前建议先看「出征」面板里的守军战力与胜算。'
                  : '无主城池由地方势力把守，没有成建制内政；攻下后即可收归本宗。'
                : '旧报只保留上一轮探明的守军与城防；刷新情报后才能确认建筑与内政。'}
            </div>
          </Section>

          <div className="btnrow">
            <Btn tone="gold" disabled={!canMarch} title={marchHint} onClick={() => nearby && openModal({ kind: 'attack', fromCityId: nearby.city.id, toCityId: city.id })}>
              {stance === 'alliance' ? '盟友' : stance && stance !== 'war' ? '需先宣战' : '出征'}
            </Btn>
            {!detailed ? (
              <Btn tone="dim" disabled={!nearby} onClick={scout}>
                刷新情报（{SCOUT_COST} 灵石）
              </Btn>
            ) : null}
            {!detailed && intelKnown && stance === 'war' && nearby ? (
              <Btn
                tone="dim"
                onClick={() => openModal({ kind: 'covert', cityId: nearby.city.id, targetCityId: city.id })}
              >
                刺杀 / 单挑
              </Btn>
            ) : null}
            {detailed && stance === 'war' && nearby ? (
              <Btn
                tone="dim"
                onClick={() => openModal({ kind: 'covert', cityId: nearby.city.id, targetCityId: city.id })}
              >
                刺杀 / 单挑
              </Btn>
            ) : null}
          </div>
        </>
      )}
    </>
  )
}

/** 城池页：己方走内政面板，非己方走敌情面板 */
function CityTab({ game, city }: { game: GameState; city: City }) {
  return city.owner === game.playerId ? (
    <OwnCityTab game={game} city={city} />
  ) : (
    <EnemyCityTab game={game} city={city} />
  )
}

function CharTab({ game, character }: { game: GameState; character: Character }) {
  const openModal = useGameStore((state) => state.openModal)
  const cultivation = cultivationPreview(game, character)
  const breakthrough = breakthroughPreview(game, character)
  const city = character.location.kind === 'city' ? game.cities[character.location.cityId] : null
  const ready = !breakthrough.blocked && !breakthrough.noTarget
  const tech = techniqueBonuses(character)

  return (
    <>
      <div className="cityhead">
        <span className="big">{character.name}</span>
        <span className="lv">{realmLabel(character.realm, character.stage)}</span>
        <span className="own" style={{ color: factionColor(game, character.factionId) }}>
          {factionName(game, character.factionId)}
        </span>
      </div>

      <Section title="修行" note={city ? city.name : '行军中'}>
        <Bar value={cultivation.progress} />
        <KV k="修为" v={fmtInt(cultivation.exp) + ' / ' + fmtInt(cultivation.need)} />
        <KV k="修炼速度" v={fmtInt(cultivation.rate) + ' / 年'} tone="up" />
        <KV k="灵根" v={ROOTS[character.root].name} tone="gold" />
        <KV k="悟性" v={COMPREHENSIONS[character.comprehension].name} />
      </Section>

      <Section title="状态">
        <div className="attrs" style={{ marginTop: 0 }}>
          <div className="a">
            <div className="k">战力</div>
            <div className="v gold">{fmtInt(charPower(game, character))}</div>
          </div>
          <div className="a">
            <div className="k">寿元</div>
            <div className="v">
              {character.age} / {charLifespan(game, character)}
            </div>
          </div>
          <div className="a">
            <div className="k">忠诚</div>
            <div className="v">{Math.round(character.loyalty)}</div>
          </div>
          <div className="a">
            <div className="k">派系</div>
            <div className="v gold">{character.clique ? SECT_CLIQUES[character.clique].name : '无'}</div>
          </div>
        </div>
        <div className="tags" style={{ marginTop: 10 }}>
          {character.traits.length === 0 ? <Tag tone="dim">无特殊词条</Tag> : null}
          {character.traits.map((key) => (
            <Tag key={key} tone={TRAITS[key]?.kind === 'negative' ? 'red' : TRAITS[key]?.kind === 'positive' ? 'gold' : undefined} title={TRAITS[key]?.desc}>
              {TRAITS[key]?.name ?? key}
            </Tag>
          ))}
        </div>
      </Section>

      <Section title="功法" note={character.techniques.length + ' / ' + techniqueSlots(character.realm) + ' 槽'}>
        {character.techniques.length === 0 ? (
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>尚未习得功法。功法书可在藏经阁抄录、秘境或坊市秘宝阁获得。</div>
        ) : (
          <div className="tags" style={{ marginTop: 0 }}>
            {character.techniques.map((key) => (
              <Tag key={key} tone={TECHNIQUES[key]?.tier >= 3 ? 'gold' : undefined} title={TECHNIQUES[key]?.desc}>
                {TECHNIQUES[key]?.name ?? key}
              </Tag>
            ))}
          </div>
        )}
        <div style={{ marginTop: 6, fontSize: 10, color: 'var(--muted)' }}>
          功法总加成：战力 +{Math.round(tech.powerPct * 100)}% · 修炼 +{Math.round(tech.cultPct * 100)}% · 突破 +
          {tech.breakBonus}%
        </div>
      </Section>

      <div className="btnrow">
        <Btn tone="gold" onClick={() => openModal({ kind: 'character', charId: character.id })}>
          查看档案
        </Btn>
        <Btn
          tone="dim"
          disabled={!ready}
          title={breakthrough.blocked ?? ''}
          onClick={() => openModal({ kind: 'breakthrough', charId: character.id })}
        >
          {ready ? '准备突破' : '修为未满'}
        </Btn>
      </div>
    </>
  )
}

function FactionTab({ game }: { game: GameState }) {
  const selectCity = useGameStore((state) => state.selectCity)
  const factionRows = factionOverviewRows(game)
  const owned = Object.values(game.cities).filter((city) => city.owner === game.playerId)

  return (
    <>
      <Section title="天下形势" note={factionRows.length + ' 家'}>
        <FactionList rows={factionRows} maxHeight={220} />
      </Section>

      <Section title="本宗城池" note={owned.length + ' 座'}>
        <OwnCityList game={game} cities={owned} onSelect={selectCity} maxHeight={160} />
      </Section>

      <Section title="仓库">
        <div className="kv-grid">
          <KV k="灵石" v={fmtInt(game.factions[game.playerId].resources.stone)} />
          <KV k="粮食" v={fmtInt(game.factions[game.playerId].resources.food)} />
          <KV k="成品" v={inventoryTotal(game, game.playerId) + ' 件'} />
          <KV k="声望" v={fmtInt(game.factions[game.playerId].resources.reputation)} />
          <KV k="战报" v={game.stats.battles + ' 战 · 取城 ' + game.stats.citiesTaken} />
          <KV k="破境" v={game.stats.breakthroughs + ' 次 · 失败 ' + game.stats.breakthroughsFailed} />
        </div>
      </Section>
    </>
  )
}

function EventTab({ game }: { game: GameState }) {
  return (
    <Section title="纪事" note={'共 ' + game.log.length + ' 条'}>
      <EventList game={game} />
    </Section>
  )
}

type DiplomacyRow = ReturnType<typeof diplomacyRows>[number]

const STANCE_ORDER: Record<DiplomacyRow['stance'], number> = {
  alliance: 0,
  war: 1,
  friendly: 2,
  neutral: 3,
  hostile: 4,
}

const DIPLOMACY_SORTS: readonly ListSort<DiplomacyRow>[] = [
  {
    key: 'stance',
    label: '态度',
    compare: (a, b) =>
      STANCE_ORDER[a.stance] - STANCE_ORDER[b.stance] ||
      b.relation - a.relation ||
      compareZh(a.name, b.name),
  },
  {
    key: 'relation',
    label: '关系',
    compare: (a, b) =>
      b.relation - a.relation || b.power - a.power || compareZh(a.name, b.name),
  },
  {
    key: 'power',
    label: '战力',
    compare: (a, b) =>
      b.power - a.power || b.cities - a.cities || compareZh(a.name, b.name),
  },
  { key: 'name', label: '名称', compare: (a, b) => compareZh(a.name, b.name) },
]

function diplomacyText(row: DiplomacyRow): string {
  return [
    row.name,
    stanceName(row.stance),
    relationLabel(row.relation),
    row.cities + ' 城',
    fmtInt(row.power),
    row.alive ? '存续' : '已亡',
  ].join(' ')
}

function DiplomacyTab({ game }: { game: GameState }) {
  const dispatch = useGameStore((state) => state.dispatch)
  const alliance = allianceOf(game, game.playerId)
  const player = game.factions[game.playerId]
  const rows = diplomacyRows(game)
  const offers = game.diplomacyOffers
  const electionRows = alliance ? electionPreview(game, alliance) : []
  const campaigned = alliance ? (alliance.campaignBonus[game.playerId] ?? 0) >= 18 : false
  const targetCities = Object.values(game.cities).filter(
    (city) => city.owner !== game.playerId && !(city.owner && alliance?.members.includes(city.owner)),
  )

  return (
    <>
      {offers.length > 0 ? (
        <Section title="外交来使" note={offers.length + ' 封'}>
          {offers.map((offer) => (
            <div className="diplo-offer" key={offer.id}>
              <div className="diplo-offer-head">
                <b>{game.factions[offer.fromFactionId]?.name ?? '来使'}</b>
                <Tag tone={offer.kind === 'alliance' ? 'gold' : undefined}>
                  {offer.kind === 'alliance' ? '结盟' : '停战'}
                </Tag>
              </div>
              <div className="diplo-offer-note">{offer.note}</div>
              <div className="btnrow">
                <Btn size="sm" tone="gold" onClick={() => dispatch({ kind: 'acceptDiploOffer', offerId: offer.id })}>
                  接受
                </Btn>
                <Btn size="sm" tone="dim" onClick={() => dispatch({ kind: 'rejectDiploOffer', offerId: offer.id })}>
                  拒绝
                </Btn>
              </div>
            </div>
          ))}
        </Section>
      ) : null}

      <Section
        title={alliance ? '「' + alliance.name + '」' : '联盟'}
        note={alliance ? alliance.members.length + ' / ' + ALLIANCE_MAX_MEMBERS + ' 家' : '未结盟'}
      >
        {alliance ? (
          <>
            <KV
              k="盟主"
              v={(game.factions[alliance.leaderId]?.name ?? '—') + (alliance.leaderId === game.playerId ? '（你）' : '')}
              tone={alliance.leaderId === game.playerId ? 'gold' : undefined}
            />
            <KV k="成员" v={alliance.members.map((id) => game.factions[id]?.name ?? id).join('、')} />
            <KV k="共同目标" v={alliance.targetCityId ? game.cities[alliance.targetCityId]?.name ?? '—' : '未指定'} />
            <KV k="下届选举" v={'第 ' + alliance.electionDueTurn + ' 回合（每 ' + ELECTION_INTERVAL + ' 回合）'} />
            <div className="tags" style={{ marginTop: 8 }}>
              {electionRows.map((row) => (
                <Tag key={row.factionId} tone={row.isLeader ? 'gold' : undefined}>
                  {row.name} {row.votes}票 / 威望 {row.prestige}
                  {row.isPlayer ? ' · 你' : ''}
                </Tag>
              ))}
            </div>
            <div className="btnrow" style={{ marginTop: 8 }}>
              <Btn
                size="sm"
                tone="gold"
                disabled={campaigned || player.resources.stone < CAMPAIGN_STONE || player.resources.reputation < CAMPAIGN_REPUTATION}
                title={'花费 ' + CAMPAIGN_STONE + ' 灵石与 ' + CAMPAIGN_REPUTATION + ' 声望，威望 +18'}
                onClick={() => dispatch({ kind: 'campaignElection' })}
              >
                {campaigned ? '本轮已竞选' : '竞选盟主'}
              </Btn>
              <Btn size="sm" tone="dim" onClick={() => dispatch({ kind: 'leaveAlliance' })}>
                退出联盟
              </Btn>
            </div>
            {alliance.leaderId === game.playerId ? (
              <label className="diplo-target">
                <span>指定共同目标</span>
                <select
                  value={alliance.targetCityId ?? ''}
                  onChange={(event) => {
                    if (event.target.value) dispatch({ kind: 'setAllianceTarget', cityId: event.target.value })
                  }}
                >
                  <option value="">未指定</option>
                  {targetCities.map((city) => (
                    <option value={city.id} key={city.id}>
                      {city.name}
                      {city.owner ? '（' + (game.factions[city.owner]?.name ?? '') + '）' : '（无主）'}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </>
        ) : (
          <div style={{ fontSize: 11, lineHeight: 1.8, color: 'var(--muted)' }}>
            尚未结盟。与关系 ≥30 的势力可提议结盟；联盟最多 {ALLIANCE_MAX_MEMBERS} 家，盟主每 {ELECTION_INTERVAL} 回合由成员推选。
            盟主可指定共同进攻目标，并抽取盟员 5% 年入。
          </div>
        )}
      </Section>

      <Section title="天下势力" note={rows.length + ' 家'}>
        <FilterList
          rows={rows}
          rowId={(row) => row.factionId}
          rowText={diplomacyText}
          sorts={DIPLOMACY_SORTS}
          defaultSort="stance"
          unit="家"
          searchPlaceholder="搜索势力 / 态度"
          empty="暂无其他势力"
          noMatch="没有匹配的势力"
          maxHeight={340}
          renderRow={(row) => {
            const reason = canProposeAlliance(game, game.playerId, row.factionId)
            const atWar = row.stance === 'war'
            const ally = row.stance === 'alliance'
            return (
              <div className="diplo-row">
                <div className="diplo-row-head">
                  <span className="flag" style={{ background: row.color }} />
                  <b>{row.name}</b>
                  <Tag tone={ally ? 'gold' : atWar ? 'red' : undefined}>{stanceName(row.stance)}</Tag>
                  <span className="diplo-rel">
                    {row.relation > 0 ? '+' : ''}
                    {Math.round(row.relation)} · {relationLabel(row.relation)}
                  </span>
                </div>
                <div className="diplo-row-meta">
                  {row.cities} 城 · 战力 {fmtInt(row.power)} · {row.alive ? '存续' : '已亡'}
                </div>
                <Bar value={(row.relation + 100) / 200} tone={row.relation < -30 ? 'red' : row.relation > 30 ? 'gold' : ''} />
                {!ally && row.alive ? (
                  <div className="btnrow">
                    <Btn
                      size="sm"
                      tone="gold"
                      disabled={!!reason}
                      title={reason ?? '结盟（需关系 ≥30，联盟未满）'}
                      onClick={() => dispatch({ kind: 'proposeAlliance', factionId: row.factionId })}
                    >
                      结盟
                    </Btn>
                    {atWar ? (
                      <Btn
                        size="sm"
                        tone="dim"
                        disabled={player.resources.stone < 600 || player.resources.reputation < 5}
                        onClick={() => dispatch({ kind: 'proposePeace', factionId: row.factionId })}
                      >
                        停战
                      </Btn>
                    ) : (
                      <>
                        <Btn size="sm" tone="dim" onClick={() => dispatch({ kind: 'gift', factionId: row.factionId })}>
                          赠礼
                        </Btn>
                        <Btn
                          size="sm"
                          tone="dim"
                          onClick={() => dispatch({ kind: 'declareWar', factionId: row.factionId })}
                        >
                          宣战
                        </Btn>
                      </>
                    )}
                  </div>
                ) : null}
              </div>
            )
          }}
        />
      </Section>
    </>
  )
}

export function RightPanel() {
  const game = useGameStore((state) => state.game)
  const ui = useGameStore((state) => state.ui)
  const setTab = useGameStore((state) => state.setTab)
  const city = ui.selectedCityId ? game.cities[ui.selectedCityId] : null
  const character = ui.selectedCharId ? game.characters[ui.selectedCharId] : null

  return (
    <aside className="right panel scroll">
      <TabBar tabs={TABS} active={ui.tab} onChange={setTab} />
      {ui.tab === 'city' ? city ? <CityTab game={game} city={city} /> : <Empty>点击地图上的城池查看详情</Empty> : null}
      {ui.tab === 'char' ? character ? <CharTab game={game} character={character} /> : <Empty>点击驻军中的修士查看详情</Empty> : null}
      {ui.tab === 'faction' ? <FactionTab game={game} /> : null}
      {ui.tab === 'diplomacy' ? <DiplomacyTab game={game} /> : null}
      {ui.tab === 'event' ? <EventTab game={game} /> : null}
    </aside>
  )
}
